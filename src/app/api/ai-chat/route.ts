import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import { db } from '@/lib/db'
import { isUnauthorized, requireUserId } from '@/lib/auth'
import { chatRequestSchema, readJson, validationError } from '@/lib/api-validation'
import { getCyclePrediction, getCycleRiskAssessment } from '@/lib/cycle-prediction'
import { getFallbackResponse, type PageContext } from '@/lib/chat-fallback'
import { generateWithModelRotation } from '@/lib/ai-models'
import { citationsFor, ensureUserKnowledge, searchUserKnowledge } from '@/lib/rag'
import { groundedResponse, urgentGuidance } from '@/lib/grounded-chat'
import { generalTopicFor, localGeneralGuidance } from '@/lib/general-ai'
import { requestedDateRange } from '@/lib/retrieval-local'
import { generateLocalRag } from '@/lib/rag-generation'
import { AI_CONSENT_VERSION } from '@/lib/ai-consent'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const CHAT_RATE_LIMIT_PER_MINUTE = 8

function configuredGeminiKey() {
  const value = String(process.env.GEMINI_API_KEY ?? '').trim()
  return process.env.GEMINI_FREE_TIER_ELIGIBLE_DEPLOYMENT === 'true' && value && value !== 'your_actual_api_key_here' ? value : ''
}

function serializeMessage(message: {
  id: string
  role: string
  content: string
  provider: string
  model: string
  mode: string
  citations: unknown
  status: string
  createdAt: Date
}) {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    provider: message.provider,
    model: message.model,
    mode: message.mode,
    citations: Array.isArray(message.citations) ? message.citations : [],
    status: message.status,
    createdAt: message.createdAt.toISOString(),
  }
}

function preferencePayload(preference: {
  cloudAiEnabled: boolean
  consentVersion: string
  consentedAt: Date | null
  decisionAt: Date | null
} | null) {
  return {
    cloudAiEnabled: Boolean(preference?.cloudAiEnabled && preference.consentVersion === AI_CONSENT_VERSION && preference.consentedAt),
    consentVersion: preference?.consentVersion ?? '',
    consentedAt: preference?.consentedAt?.toISOString() ?? null,
    decisionAt: preference?.decisionAt?.toISOString() ?? null,
    consentRequired: false,
    currentConsentVersion: AI_CONSENT_VERSION,
    cloudAvailable: Boolean(configuredGeminiKey()),
  }
}

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId()
    const requestedId = new URL(req.url).searchParams.get('conversationId')
    const [preference, conversations] = await Promise.all([
      db.aiPreference.findUnique({ where: { userId } }),
      db.chatConversation.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 20,
        select: { id: true, title: true, createdAt: true, updatedAt: true },
      }),
    ])

    const conversationId = requestedId ?? conversations[0]?.id ?? null
    const conversation = conversationId
      ? await db.chatConversation.findFirst({
          where: { id: conversationId, userId },
          include: { messages: { orderBy: { createdAt: 'asc' }, take: 100 } },
        })
      : null

    if (requestedId && !conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })

    return NextResponse.json({
      conversation: conversation ? {
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
      } : null,
      conversations: conversations.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      })),
      messages: conversation?.messages.map(serializeMessage) ?? [],
      preference: preferencePayload(preference),
    })
  } catch (error) {
    if (isUnauthorized(error)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    console.error('Failed to load chat')
    return NextResponse.json({ error: 'Failed to load chat' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId()
    const body = await readJson(req, chatRequestSchema)

    const recentMessages = await db.chatMessage.count({
      where: {
        userId,
        role: 'user',
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
    })
    if (recentMessages >= CHAT_RATE_LIMIT_PER_MINUTE) {
      return NextResponse.json(
        { error: 'Too many chat messages. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      )
    }

    let conversation = body.conversationId
      ? await db.chatConversation.findFirst({ where: { id: body.conversationId, userId } })
      : null
    if (body.conversationId && !conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    if (!conversation) conversation = await db.chatConversation.create({ data: { userId } })

    await db.chatMessage.create({
      data: {
        role: 'user',
        content: body.message,
        mode: 'user',
        conversationId: conversation.id,
        userId,
      },
    })

    await ensureUserKnowledge(userId)
    const [preference, profile, healthLogs] = await Promise.all([
      db.aiPreference.findUnique({ where: { userId } }),
      db.userProfile.findUnique({ where: { userId } }),
      db.healthLog.findMany({ where: { userId }, orderBy: { date: 'desc' }, take: 365 }),

    ])
    const cloudAllowed = Boolean(
      preference?.cloudAiEnabled &&
      preference.consentVersion === AI_CONSENT_VERSION &&
      preference.consentedAt
    )
    const chunks = await searchUserKnowledge(userId, body.message, { limit: 10000 })
    const prediction = getCyclePrediction({ profile, healthLogs })
    const guidance = getCycleRiskAssessment({ profile, healthLogs, prediction })

    const urgent = urgentGuidance(body.message)
    const grounded = urgent ? null : groundedResponse(body.message, chunks)
    const topic = urgent ? null : generalTopicFor(body.message)
    const personal = /\b(my|me|mine|i|last|today|yesterday|compare|summarize|summary)\b/i.test(body.message) || Boolean(requestedDateRange(body.message))
    const wantsEducation = !personal || /\b(tips|explain|general|advice|how can)\b/i.test(body.message)
    const localGeneration = personal && !urgent && chunks.length ? await generateLocalRag(body.message, chunks) : null
    const used = localGeneration?.used ?? grounded?.used ?? []
    const citations = citationsFor(used)
    let responseText: string | null = urgent ?? localGeneration?.text ?? grounded?.text ?? null
    let provider = 'nariaid'
    let model = localGeneration?.model ?? 'local-retrieval'
    let mode = localGeneration ? 'local-rag' : 'local-risk-assistant'
    let fallbackReason = cloudAllowed ? '' : 'cloud-disabled'

    // The free API receives only a fixed educational prompt. Private records,
    // messages, page context and conversation history never enter the request.
    if (cloudAllowed && profile && profile.age >= 18 && topic && wantsEducation && configuredGeminiKey()) {
      const rotation = await generateWithModelRotation({
        apiKey: configuredGeminiKey(),
        topic,
      })
      if (rotation.attempts.length) {
        try {
          await db.chatGenerationAttempt.createMany({
            data: rotation.attempts.map((attempt) => ({
              ...attempt,
              conversationId: conversation!.id,
              userId,
            })),
          })
        } catch {
          console.error('Failed to record model attempt metadata')
        }
      }
      if (rotation.text && rotation.provider && rotation.model) {
        responseText = responseText ? `${responseText}\n\nGeneral information\n${rotation.text}` : rotation.text
        provider = rotation.provider
        model = rotation.model
        mode = 'cloud-general'
      } else {
        fallbackReason = rotation.blocked ? 'provider-safety-block' : 'models-unavailable'
      }
    } else if (cloudAllowed && !configuredGeminiKey()) {
      fallbackReason = 'missing-api-key'
    }

    if (!responseText && topic && !personal) responseText = localGeneralGuidance(topic)
    if (!responseText && requestedDateRange(body.message) && !chunks.length) {
      responseText = 'I could not find matching entries for that date range. Try another date or add a log first.'
    }
    if (!responseText) {
      responseText = getFallbackResponse(body.message, guidance, prediction, body.pageContext)
    }

    const assistantMessage = await db.chatMessage.create({
      data: {
        role: 'assistant',
        content: responseText,
        provider,
        model,
        mode,
        citations: citations as unknown as Prisma.InputJsonValue,
        status: 'completed',
        conversationId: conversation.id,
        userId,
      },
    })

    const title = conversation.title === 'New conversation'
      ? body.message.replace(/\s+/g, ' ').slice(0, 56)
      : conversation.title
    await db.chatConversation.update({ where: { id: conversation.id }, data: { title, updatedAt: new Date() } })

    return NextResponse.json({
      response: responseText,
      conversationId: conversation.id,
      conversationTitle: title,
      message: serializeMessage(assistantMessage),
      provider,
      model,
      mode,
      sources: citations,
      fallbackReason: fallbackReason || null,
      riskLevel: guidance.riskLevel,
      modelEstimate: guidance.modelSignals[0]?.estimatedMarkerProbability ?? null,
      dataQuality: guidance.dataQuality.status,
    })
  } catch (error) {
    if (error instanceof ZodError) return validationError(error)
    if (isUnauthorized(error)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    console.error('Failed to process chat message')
    return NextResponse.json({ error: 'Failed to process message' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = await requireUserId()
    const conversationId = new URL(req.url).searchParams.get('conversationId')
    if (!conversationId) return NextResponse.json({ error: 'Conversation ID required' }, { status: 400 })
    const result = await db.chatConversation.deleteMany({ where: { id: conversationId, userId } })
    if (!result.count) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (isUnauthorized(error)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json({ error: 'Failed to delete conversation' }, { status: 500 })
  }
}
