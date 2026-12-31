import { createHash } from 'crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import { db } from '@/lib/db'
import { getCyclePrediction, getCycleRiskAssessment } from '@/lib/cycle-prediction'
import { LOCAL_EMBEDDING_MODEL, LOCAL_EMBEDDING_DIMENSIONS, localEmbedding, localRelevance, requestedDateRange, isGeneralRecordQuery } from '@/lib/retrieval-local'

export const EMBEDDING_MODEL = LOCAL_EMBEDDING_MODEL
export const EMBEDDING_DIMENSIONS = LOCAL_EMBEDDING_DIMENSIONS

type RagClient = PrismaClient | Prisma.TransactionClient

export interface KnowledgeChunkInput {
  sourceType: 'profile' | 'health-log' | 'wellness' | 'calendar-event' | 'reminder' | 'fedcycle-guidance'
  sourceId: string
  sourceDate: Date | null
  title: string
  content: string
  metadata: Record<string, string | number | boolean | null>
}

export interface RetrievedKnowledge {
  id: string
  sourceType: string
  sourceDate: Date | null
  title: string
  content: string
  metadata: Record<string, unknown> | null
  score: number
}

export interface RagCitation {
  label: string
  sourceType: string
  date: string | null
}

interface HealthLogLike {
  id: string
  date: string
  mood: number
  energy: number
  sleep: number
  stress: number
  pain: number
  symptoms: string
  notes: string
  waterIntake: number
  exercise: string
  weight: number
}

interface WellnessLike {
  id: string
  date: string
  meditation: number
  gratitude: string
  affirmations: string
  selfCare: string
  journalEntry: string
}

interface CalendarEventLike {
  id: string
  title: string
  date: string
  endDate: string
  type: string
  notes: string
}

interface ReminderLike {
  id: string
  title: string
  description: string
  time: string
  frequency: string
  category: string
  active: boolean
}

interface ProfileLike {
  id: string
  age: number
  lifeStage: string
  cycleLength: number
  lastPeriodStart: string
  healthGoals: string
}

function parseRecordDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const parsed = new Date(`${value}T12:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function stripDirectIdentifiers(value: string): string {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email removed]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[phone removed]')
    .replace(/\b(?:c[a-z0-9]{20,}|[0-9a-f]{24,}|[0-9a-f]{8}-[0-9a-f-]{27,})\b/gi, '[identifier removed]')
    .trim()
}

function clean(value: string | null | undefined, max = 3000) {
  return stripDirectIdentifiers(String(value ?? '')).slice(0, max)
}

function labelDate(value: Date | null) {
  if (!value) return null
  return value.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function buildHealthLogChunk(log: HealthLogLike): KnowledgeChunkInput {
  const sourceDate = parseRecordDate(log.date)
  const values = [
    `Date: ${log.date}`,
    `Mood: ${log.mood}/10`,
    `Energy: ${log.energy}/10`,
    `Sleep: ${log.sleep} hours or tracker score`,
    `Stress: ${log.stress}/10`,
    `Pain: ${log.pain}/10`,
    `Symptoms: ${clean(log.symptoms) || 'none recorded'}`,
    `Notes: ${clean(log.notes) || 'none recorded'}`,
    `Water: ${log.waterIntake} cups`,
    `Exercise: ${clean(log.exercise, 500) || 'none recorded'}`,
    `Weight: ${log.weight > 0 ? `${log.weight} kg` : 'not recorded'}`,
  ]
  return {
    sourceType: 'health-log',
    sourceId: log.id,
    sourceDate,
    title: `Health log${labelDate(sourceDate) ? `, ${labelDate(sourceDate)}` : ''}`,
    content: values.join('\n'),
    metadata: { date: log.date, pain: log.pain, stress: log.stress, sleep: log.sleep },
  }
}

export function buildWellnessChunk(entry: WellnessLike): KnowledgeChunkInput {
  const sourceDate = parseRecordDate(entry.date)
  return {
    sourceType: 'wellness',
    sourceId: entry.id,
    sourceDate,
    title: `Wellness entry${labelDate(sourceDate) ? `, ${labelDate(sourceDate)}` : ''}`,
    content: [
      `Date: ${entry.date}`,
      `Meditation: ${entry.meditation} minutes`,
      `Gratitude: ${clean(entry.gratitude) || 'not recorded'}`,
      `Affirmations: ${clean(entry.affirmations) || 'not recorded'}`,
      `Self care: ${clean(entry.selfCare) || 'not recorded'}`,
      `Journal: ${clean(entry.journalEntry, 5000) || 'not recorded'}`,
    ].join('\n'),
    metadata: { date: entry.date, meditation: entry.meditation },
  }
}

export function buildCalendarEventChunk(event: CalendarEventLike): KnowledgeChunkInput {
  const sourceDate = parseRecordDate(event.date)
  return {
    sourceType: 'calendar-event',
    sourceId: event.id,
    sourceDate,
    title: `Cycle calendar${labelDate(sourceDate) ? `, ${labelDate(sourceDate)}` : ''}`,
    content: [
      `Date: ${event.date}${event.endDate ? ` through ${event.endDate}` : ''}`,
      `Event: ${clean(event.title, 200)}`,
      `Type: ${clean(event.type, 80)}`,
      `Notes: ${clean(event.notes) || 'none recorded'}`,
    ].join('\n'),
    metadata: { date: event.date, type: event.type },
  }
}

export function buildReminderChunk(reminder: ReminderLike): KnowledgeChunkInput {
  return {
    sourceType: 'reminder',
    sourceId: reminder.id,
    sourceDate: null,
    title: `Health reminder: ${clean(reminder.title, 120)}`,
    content: [
      `Reminder: ${clean(reminder.title, 200)}`,
      `Description: ${clean(reminder.description, 1000) || 'none recorded'}`,
      `Time: ${clean(reminder.time, 30)}`,
      `Frequency: ${clean(reminder.frequency, 50)}`,
      `Category: ${clean(reminder.category, 50)}`,
      `Active: ${reminder.active ? 'yes' : 'no'}`,
    ].join('\n'),
    metadata: { category: reminder.category, active: reminder.active },
  }
}

export function buildProfileChunk(profile: ProfileLike): KnowledgeChunkInput {
  let goals = profile.healthGoals
  try {
    const parsed = JSON.parse(profile.healthGoals)
    if (Array.isArray(parsed)) goals = parsed.filter((value): value is string => typeof value === 'string').join(', ')
  } catch {}
  return {
    sourceType: 'profile',
    sourceId: profile.id,
    sourceDate: null,
    title: 'Health profile baseline',
    content: [
      `Age: ${profile.age}`,
      `Life stage: ${clean(profile.lifeStage, 60)}`,
      `Usual cycle length: ${profile.cycleLength} days`,
      `Last period start: ${profile.lastPeriodStart || 'not recorded'}`,
      `Health goals: ${clean(goals) || 'not recorded'}`,
    ].join('\n'),
    metadata: { lifeStage: profile.lifeStage, cycleLength: profile.cycleLength },
  }
}

export function buildFedCycleChunk({ profile, healthLogs }: { profile: ProfileLike | null; healthLogs: HealthLogLike[] }): KnowledgeChunkInput {
  const prediction = getCyclePrediction({ profile, healthLogs })
  const guidance = getCycleRiskAssessment({ profile, healthLogs, prediction })
  const signal = guidance.modelSignals[0]
  return {
    sourceType: 'fedcycle-guidance',
    sourceId: 'current',
    sourceDate: new Date(),
    title: 'Current FedCycle and tracker guidance',
    content: [
      `Guidance: ${guidance.title}`,
      `Summary: ${guidance.summary}`,
      `Risk level: ${guidance.riskLevel}`,
      `Next period estimate: ${prediction.predictedNextPeriodLabel}`,
      `Current phase: ${prediction.currentPhase}`,
      `Unusual-bleeding pattern estimate: ${signal ? `${Math.round(signal.estimatedMarkerProbability * 100)}%` : 'not available'}`,
      `Input confidence: ${signal?.confidence ?? 'low'}`,
      `Data quality: ${guidance.dataQuality.status}`,
      `Risk factors: ${guidance.riskFactors.slice(0, 4).join(' ') || 'none identified'}`,
      'This compares tracker patterns with FedCycle records. It is not a diagnosis or a general disease-risk score.',
    ].join('\n'),
    metadata: {
      riskLevel: guidance.riskLevel,
      dataQuality: guidance.dataQuality.status,
      modelEstimate: signal?.estimatedMarkerProbability ?? null,
    },
  }
}

function contentHash(chunk: KnowledgeChunkInput) {
  return createHash('sha256').update(`${chunk.title}\n${chunk.content}`).digest('hex')
}

export async function upsertKnowledgeChunk(client: RagClient, userId: string, chunk: KnowledgeChunkInput) {
  const hash = contentHash(chunk)
  const key = { userId_sourceType_sourceId: { userId, sourceType: chunk.sourceType, sourceId: chunk.sourceId } }
  const existing = await client.healthKnowledgeChunk.findUnique({
    where: key,
    select: { id: true, contentHash: true, embeddingModel: true },
  })
  if (existing?.contentHash === hash) {
    return { id: existing.id, changed: false, needsEmbedding: existing.embeddingModel !== EMBEDDING_MODEL }
  }

  const saved = await client.healthKnowledgeChunk.upsert({
    where: key,
    update: {
      sourceDate: chunk.sourceDate,
      title: chunk.title,
      content: chunk.content,
      metadata: chunk.metadata as Prisma.InputJsonValue,
      contentHash: hash,
      embeddingModel: '',
    },
    create: {
      userId,
      sourceType: chunk.sourceType,
      sourceId: chunk.sourceId,
      sourceDate: chunk.sourceDate,
      title: chunk.title,
      content: chunk.content,
      metadata: chunk.metadata as Prisma.InputJsonValue,
      contentHash: hash,
    },
    select: { id: true },
  })
  if (existing) await client.$executeRaw`UPDATE "HealthKnowledgeChunk" SET "embedding" = NULL WHERE "id" = ${saved.id} AND "contentHash" = ${hash}`
  return { id: saved.id, changed: true, needsEmbedding: true }
}

export async function removeKnowledgeChunk(client: RagClient, userId: string, sourceType: string, sourceId: string) {
  await client.healthKnowledgeChunk.deleteMany({ where: { userId, sourceType, sourceId } })
}

// Embeddings are generated locally even when cloud AI is disabled.
export async function refreshChunkEmbeddings(userId: string, chunks: Array<{ id: string; text: string }>) {
  let embedded = 0
  const valid = chunks.filter(chunk => chunk.text.includes('\n'))
  for (let start = 0; start < valid.length; start += 40) {
    const batch = valid.slice(start, start + 40)
    const values = batch.map(chunk => {
      const hash = createHash('sha256').update(chunk.text).digest('hex')
      const vector = `[${localEmbedding(chunk.text).join(',')}]`
      return Prisma.sql`(${chunk.id}, ${hash}, ${vector}::vector)`
    })
    embedded += await db.$executeRaw`UPDATE "HealthKnowledgeChunk" AS target
      SET "embedding" = data.embedding, "embeddingModel" = ${EMBEDDING_MODEL}, "updatedAt" = CURRENT_TIMESTAMP
      FROM (VALUES ${Prisma.join(values)}) AS data(id, hash, embedding)
      WHERE target."id" = data.id AND target."userId" = ${userId} AND target."contentHash" = data.hash`
  }
  return embedded
}

export async function refreshChunkEmbedding(userId: string, chunkId: string, text: string) {
  return (await refreshChunkEmbeddings(userId, [{ id: chunkId, text }])) === 1
}

export async function syncChunk(userId: string, chunk: KnowledgeChunkInput, client: RagClient = db) {
  return upsertKnowledgeChunk(client, userId, chunk)
}

export async function backfillUserKnowledge(userId: string, { embed = false }: { embed?: boolean } = {}) {
  const syncStarted = new Date()
  const [profile, healthLogs, wellnessEntries, calendarEvents, reminders] = await Promise.all([
    db.userProfile.findUnique({ where: { userId } }),
    db.healthLog.findMany({ where: { userId }, orderBy: { date: 'desc' } }),
    db.wellnessEntry.findMany({ where: { userId }, orderBy: { date: 'desc' } }),
    db.calendarEvent.findMany({ where: { userId }, orderBy: { date: 'desc' } }),
    db.reminder.findMany({ where: { userId } }),
  ])
  const chunks: KnowledgeChunkInput[] = [
    ...(profile ? [buildProfileChunk(profile)] : []),
    ...healthLogs.map(buildHealthLogChunk),
    ...wellnessEntries.map(buildWellnessChunk),
    ...calendarEvents.map(buildCalendarEventChunk),
    ...reminders.map(buildReminderChunk),
    buildFedCycleChunk({ profile, healthLogs: healthLogs.slice(0, 365) }),
  ]

  const existing = await db.healthKnowledgeChunk.findMany({
    where: { userId },
    select: { id: true, sourceType: true, sourceId: true, contentHash: true, embeddingModel: true },
  })
  const bySource = new Map(existing.map(row => [`${row.sourceType}:${row.sourceId}`, row]))
  const sourceKeys = new Set(chunks.map(chunk => `${chunk.sourceType}:${chunk.sourceId}`))
  const stale = existing.filter(row => !sourceKeys.has(`${row.sourceType}:${row.sourceId}`))
  if (stale.length) await db.healthKnowledgeChunk.deleteMany({ where: { userId, id: { in: stale.map(row => row.id) }, updatedAt: { lte: syncStarted } } })

  const missing = chunks.filter(chunk => !bySource.has(`${chunk.sourceType}:${chunk.sourceId}`))
  for (let start = 0; start < missing.length; start += 100) {
    await db.healthKnowledgeChunk.createMany({
      data: missing.slice(start, start + 100).map(chunk => ({
        userId, sourceType: chunk.sourceType, sourceId: chunk.sourceId, sourceDate: chunk.sourceDate,
        title: chunk.title, content: chunk.content, metadata: chunk.metadata as Prisma.InputJsonValue,
        contentHash: contentHash(chunk),
      })),
      skipDuplicates: true,
    })
  }
  let changed = missing.length
  for (const chunk of chunks) {
    const row = bySource.get(`${chunk.sourceType}:${chunk.sourceId}`)
    if (row && row.contentHash !== contentHash(chunk)) {
      const result = await upsertKnowledgeChunk(db, userId, chunk)
      if (result.changed) changed++
    }
  }
  const current = await db.healthKnowledgeChunk.findMany({
    where: { userId, embeddingModel: { not: EMBEDDING_MODEL } },
    select: { id: true, title: true, content: true },
  })
  const pendingEmbeddings = embed ? current.map(row => ({ id: row.id, text: `${row.title}\n${row.content}` })) : []
  const embedded = embed ? await refreshChunkEmbeddings(userId, pendingEmbeddings) : 0
  return { total: chunks.length, changed, embedded }
}

export async function syncFedCycleKnowledge(client: RagClient, userId: string) {
  const [profile, healthLogs] = await Promise.all([
    client.userProfile.findUnique({ where: { userId } }),
    client.healthLog.findMany({ where: { userId }, orderBy: { date: 'desc' }, take: 365 }),
  ])
  const chunk = buildFedCycleChunk({ profile, healthLogs })
  const result = await upsertKnowledgeChunk(client, userId, chunk)
  return { chunk, result }
}

export async function ensureUserKnowledge(userId: string) {
  // Reconcile every source, including older accounts and changes made outside the API.
  await backfillUserKnowledge(userId, { embed: true })
}

interface SearchRow {
  id: string
  sourceType: string
  sourceDate: Date | null
  title: string
  content: string
  metadata: Prisma.JsonValue | null
  semantic: number
}

export async function searchUserKnowledge(userId: string, query: string, { limit = 8 }: { allowEmbedding?: boolean; limit?: number } = {}) {
  const queryVector = localEmbedding(query)
  if (!queryVector.some(Boolean) && !isGeneralRecordQuery(query)) return []
  const vector = `[${queryVector.join(',')}]`
  let rows: SearchRow[]
  try {
    if (!queryVector.some(Boolean)) throw new Error('No query vector')
    rows = await db.$queryRaw<SearchRow[]>`SELECT "id", "sourceType", "sourceDate", "title", "content", "metadata",
      CASE WHEN "embeddingModel" = ${EMBEDDING_MODEL} AND "embedding" IS NOT NULL
        THEN greatest(0, 1 - ("embedding" <=> ${vector}::vector)) ELSE 0 END AS semantic
      FROM "HealthKnowledgeChunk" WHERE "userId" = ${userId}`
  } catch {
    const records = await db.healthKnowledgeChunk.findMany({
      where: { userId },
      select: { id: true, sourceType: true, sourceDate: true, title: true, content: true, metadata: true },
    })
    rows = records.map(row => ({ ...row, semantic: 0 }))
  }
  const range = requestedDateRange(query)
  const general = isGeneralRecordQuery(query)
  return rows.filter(row => !range || (row.sourceDate && row.sourceDate.toISOString().slice(0, 10) >= range.start && row.sourceDate.toISOString().slice(0, 10) <= range.end)).map(row => ({
    id: row.id,
    sourceType: row.sourceType,
    sourceDate: row.sourceDate,
    title: row.title,
    content: row.content,
    metadata: row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? row.metadata as Record<string, unknown> : null,
    score: localRelevance(query, row.title, row.content, Number(row.semantic), row.sourceDate) || (general && row.sourceType === 'health-log' ? 0.1 + (row.sourceDate ? Math.exp(-Math.max(0, Date.now() - row.sourceDate.getTime()) / 86400000 / 90) * 0.08 : 0) : 0),
  })).filter(row => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.sourceDate?.getTime() ?? 0) - (a.sourceDate?.getTime() ?? 0))
    .slice(0, Math.max(1, Math.min(limit, 10000)))
}

export function citationsFor(chunks: RetrievedKnowledge[]): RagCitation[] {
  return chunks.map((chunk) => ({
    label: chunk.title,
    sourceType: chunk.sourceType,
    date: chunk.sourceDate?.toISOString() ?? null,
  }))
}

export function promptContextFor(chunks: RetrievedKnowledge[], maxCharacters = 6000) {
  let used = 0
  const sections: string[] = []
  for (const [index, chunk] of chunks.entries()) {
    const section = `<record index="${index + 1}" label="${chunk.title}">\n${chunk.content}\n</record>`
    if (used + section.length > maxCharacters) break
    used += section.length
    sections.push(section)
  }
  return sections.join('\n')
}
