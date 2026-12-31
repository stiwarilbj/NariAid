import { z } from 'zod'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(value + 'T12:00:00Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
})

export const browserJournalSchema = z.object({
  version: z.literal(1),
  cycle: z.object({ start: date, length: z.number().int().min(15).max(60) }).strict().nullable(),
  entries: z.array(z.object({
    date,
    mood: z.number().int().min(1).max(5),
    energy: z.number().int().min(1).max(5).nullable(),
    sleep: z.number().min(0).max(24).nullable(),
    symptoms: z.string().max(300),
    notes: z.string().max(2000),
    period: z.boolean(),
  }).strict()).max(20000),
}).strict().refine(value => new Set(value.entries.map(entry => entry.date)).size === value.entries.length, 'Duplicate dates')

export type BrowserJournal = z.infer<typeof browserJournalSchema>
