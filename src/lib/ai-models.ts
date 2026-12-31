import { createHash } from 'crypto'
import { GoogleGenAI } from '@google/genai'
import { generalPrompt, type GeneralTopic } from '@/lib/general-ai'

// Models with a standard free tier in Google's pricing documentation.
export const MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
] as const

export interface ModelAttempt {
  provider: 'google-gemma' | 'google-gemini'
  model: string
  status: 'succeeded' | 'failed' | 'blocked'
  latencyMs: number
  errorCode: string
}

export interface RotationResult {
  text: string | null
  provider: 'google-gemma' | 'google-gemini' | null
  model: string | null
  blocked: boolean
  attempts: ModelAttempt[]
}

const discoveryCache = new Map<string, { expires: number; models: string[] }>()

async function availableModels(ai: GoogleGenAI, apiKey: string): Promise<string[]> {
  const key = createHash('sha256').update(apiKey).digest('hex')
  const cached = discoveryCache.get(key)
  if (cached && cached.expires > Date.now()) return cached.models
  try {
    const page = await ai.models.list({ config: { pageSize: 100, abortSignal: AbortSignal.timeout(2500) } })
    const advertised = new Set(page.page
      .filter(model => !model.supportedActions || model.supportedActions.includes('generateContent'))
      .map(model => model.name?.replace(/^models\//, '')))
    const models = MODEL_CHAIN.filter(model => advertised.has(model))
    // A partial or unavailable listing must not prevent a direct generation attempt.
    if (!models.length) return [...MODEL_CHAIN]
    discoveryCache.set(key, { models, expires: Date.now() + 10 * 60_000 })
    return models
  } catch {
    return [...MODEL_CHAIN]
  }
}

function errorDetails(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  const normalized = message.toLowerCase()
  if (/safety|blocked|prohibited|policy/.test(normalized)) return { code: 'SAFETY_BLOCK', retryable: false }
  if (/timed out|timeout|abort/.test(normalized)) return { code: 'TIMEOUT', retryable: true }
  if (/429|resource_exhausted|rate.?limit|quota/.test(normalized)) return { code: 'RATE_LIMIT', retryable: true }
  if (/404|not found|unsupported model|model.*unavailable/.test(normalized)) return { code: 'MODEL_UNAVAILABLE', retryable: true }
  if (/500|502|503|504|internal|unavailable|network|fetch failed/.test(normalized)) return { code: 'PROVIDER_ERROR', retryable: true }
  if (/400|401|403|invalid argument|bad request|permission/.test(normalized)) return { code: 'INVALID_REQUEST', retryable: false }
  return { code: 'PROVIDER_ERROR', retryable: true }
}

export async function generateWithModelRotation({
  apiKey,
  topic,
  timeoutMs = 8000,
}: {
  apiKey: string
  topic: GeneralTopic
  timeoutMs?: number
}): Promise<RotationResult> {
  const attempts: ModelAttempt[] = []
  if (!apiKey) return { text: null, provider: null, model: null, blocked: false, attempts }
  const { systemInstruction, contents } = generalPrompt(topic)
  const ai = new GoogleGenAI({ apiKey })
  for (const model of await availableModels(ai, apiKey)) {
    const started = Date.now()
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          temperature: 0.2,
          maxOutputTokens: 450,
          abortSignal: AbortSignal.timeout(timeoutMs),
        },
      })
      const reason = String(response.promptFeedback?.blockReason ?? '')
      const finish = String(response.candidates?.[0]?.finishReason ?? '')
      if (reason || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION/i.test(finish)) {
        attempts.push({ provider: 'google-gemini', model, status: 'blocked', latencyMs: Date.now() - started, errorCode: 'SAFETY_BLOCK' })
        return { text: null, provider: null, model: null, blocked: true, attempts }
      }
      const text = response.text?.trim()
      if (!text) throw new Error('Provider returned an empty response')
      attempts.push({ provider: 'google-gemini', model, status: 'succeeded', latencyMs: Date.now() - started, errorCode: '' })
      return { text, provider: 'google-gemini', model, blocked: false, attempts }
    } catch (error) {
      const details = errorDetails(error)
      attempts.push({ provider: 'google-gemini', model, status: details.code === 'SAFETY_BLOCK' ? 'blocked' : 'failed', latencyMs: Date.now() - started, errorCode: details.code })
      if (!details.retryable) return { text: null, provider: null, model: null, blocked: details.code === 'SAFETY_BLOCK', attempts }
    }
  }
  return { text: null, provider: null, model: null, blocked: false, attempts }
}
