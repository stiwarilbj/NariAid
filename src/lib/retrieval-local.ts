// Local, deterministic retrieval. No record text leaves the server.
import { createHash } from 'crypto'

export const LOCAL_EMBEDDING_MODEL = 'nariaid-local-hash-v1'
export const LOCAL_EMBEDDING_DIMENSIONS = 768

const topics: Record<string, string[]> = {
  sleep: ['sleep', 'sleeping', 'insomnia', 'rest', 'tired', 'fatigue', 'bedtime'],
  pain: ['pain', 'cramp', 'cramps', 'ache', 'aching', 'headache', 'pelvic'],
  cycle: ['cycle', 'period', 'menstrual', 'menstruation', 'menses', 'ovulation', 'bleeding', 'spotting', 'flow'],
  stress: ['stress', 'anxiety', 'anxious', 'worry', 'overwhelmed'],
  mood: ['mood', 'emotion', 'emotional', 'sad', 'happy', 'depression'],
  energy: ['energy', 'fatigue', 'tired', 'exhausted'],
  hydration: ['water', 'hydration', 'hydrate', 'drinking'],
  activity: ['exercise', 'activity', 'workout', 'walking', 'walk', 'fitness'],
  wellness: ['wellness', 'journal', 'gratitude', 'meditation', 'selfcare', 'affirmations'],
  reminder: ['reminder', 'reminders', 'schedule', 'scheduled'],
}
const stop = new Set('a an and are as at be been by can did do does for from had has have how i in is it me my of on or our the to was were what when which with you your about show tell please last recent record records log logs'.split(' '))

export function retrievalTerms(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const terms = new Set(words.filter(word => word.length > 2 && !stop.has(word)))
  for (const [topic, aliases] of Object.entries(topics)) {
    if (aliases.some(word => terms.has(word)) || terms.has(topic)) terms.add('topic_' + topic)
  }
  return [...terms]
}

export function localEmbedding(text: string): number[] {
  const vector = Array<number>(LOCAL_EMBEDDING_DIMENSIONS).fill(0)
  for (const term of retrievalTerms(text)) {
    const hash = createHash('sha256').update(term).digest()
    const index = hash.readUInt16BE(0) % vector.length
    vector[index] += term.startsWith('topic_') ? 2 : 1
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
  return norm ? vector.map(value => value / norm) : vector
}

export function localRelevance(query: string, title: string, content: string, semantic: number, date: Date | null): number {
  const terms = retrievalTerms(query)
  const document = new Set(retrievalTerms(title + '\n' + content))
  if (!terms.length) return 0
  const matched = terms.reduce((sum, term) => sum + (document.has(term) ? (term.startsWith('topic_') ? 3 : 1) : 0), 0)
  if (!matched) return 0
  const age = date ? Math.max(0, Date.now() - date.getTime()) / 86400000 : 180
  return matched / terms.length + Math.max(0, semantic) * 0.35 + Math.exp(-age / 90) * 0.08
}

export function requestedDateRange(query: string, now = new Date()): { start: string; end: string } | null {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const iso = (date: Date) => date.toISOString().slice(0, 10)
  const shift = (days: number) => new Date(day.getTime() + days * 86400000)
  const explicit = query.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
  if (explicit && !Number.isNaN(Date.parse(explicit)) && iso(new Date(explicit)) === explicit) {
    return { start: explicit, end: explicit }
  }
  if (/\byesterday\b/i.test(query)) return { start: iso(shift(-1)), end: iso(shift(-1)) }
  if (/\btoday\b/i.test(query)) return { start: iso(day), end: iso(day) }
  if (/\blast week\b/i.test(query)) {
    const mondayOffset = (day.getUTCDay() + 6) % 7
    return { start: iso(shift(-mondayOffset - 7)), end: iso(shift(-mondayOffset - 1)) }
  }
  const days = query.match(/\b(?:last|past) (\d{1,3}) days?\b/i)?.[1]
  if (days || /\b(?:last|past) (?:7|seven) days\b/i.test(query)) {
    const count = Math.max(1, Math.min(365, Number(days ?? 7)))
    return { start: iso(shift(1 - count)), end: iso(day) }
  }
  return null
}

export function isGeneralRecordQuery(query: string) {
  return /\b(logs?|records?|entries|check.ins?|trends?|patterns?|summary|summarize|compare)\b/i.test(query)
}
