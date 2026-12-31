import type { RetrievedKnowledge } from '@/lib/rag'
import { requestedDateRange } from '@/lib/retrieval-local'

const fields: Array<[RegExp, string]> = [
  [/\b(sleep|sleeping|insomnia|rest)\b/i, 'Sleep'],
  [/\b(stress|anxiety|anxious)\b/i, 'Stress'],
  [/\b(pain|cramp|cramps|headache|pelvic)\b/i, 'Pain'],
  [/\b(mood|emotion|emotions)\b/i, 'Mood'],
  [/\b(energy|fatigue|tired)\b/i, 'Energy'],
  [/\b(water|hydration|hydrate)\b/i, 'Water'],
  [/\b(exercise|activity|workout|walking)\b/i, 'Exercise'],
  [/\b(symptoms?|headache|spotting)\b/i, 'Symptoms'],
  [/\b(weight)\b/i, 'Weight'],
  [/\b(meditation|meditate)\b/i, 'Meditation'],
  [/\b(gratitude)\b/i, 'Gratitude'],
  [/\b(journal|journaling)\b/i, 'Journal'],
  [/\b(notes?|noted)\b/i, 'Notes'],
  [/\b(period|bleeding|flow)\b/i, 'Period'],
]

export function urgentGuidance(message: string): string | null {
  if (/\b(chest pain|trouble breathing|difficulty breathing|fainting|passed out|sudden severe pelvic pain|severe pelvic pain)\b/i.test(message)) {
    return 'If you are experiencing chest pain, trouble breathing, fainting, or sudden severe pelvic pain, seek urgent medical care now. Contact local emergency services if symptoms feel emergent.'
  }
  return null
}

export function groundedResponse(message: string, chunks: RetrievedKnowledge[]): { text: string; used: RetrievedKnowledge[] } | null {
  if (!/\b(my|me|i|mine|last|today|yesterday|compare|summarize|summary)\b/i.test(message) && !requestedDateRange(message)) return null
  const selected = fields.filter(([pattern]) => pattern.test(message)).map(([, field]) => field)
  const browserJournal = chunks.some(chunk => chunk.sourceType === 'browser-journal')
  if (browserJournal && selected.includes('Pain') && !selected.includes('Symptoms')) selected.push('Symptoms')
  const generic = /\b(logs?|records?|entries|check.ins?|trends?|patterns?|summary|summarize|compare)\b/i.test(message) || Boolean(requestedDateRange(message))
  const special: Array<[RegExp, string]> = [
    [/\b(reminders?|schedule)\b/i, 'reminder'],
    [/\b(calendar|events?)\b/i, 'calendar-event'],
    [/\b(profile|goals?)\b/i, 'profile'],
    [/\b(next period|cycle phase|period prediction|cycle prediction)\b/i, 'fedcycle-guidance'],
  ]
  for (const [pattern, type] of special) {
    if (!pattern.test(message)) continue
    const matches = chunks.filter(chunk => chunk.sourceType === type).slice(0, 4)
    if (!matches.length) return { text: 'I could not find matching records for that request. Add the relevant information or try another date.', used: [] }
    const labels = matches.map(chunk => {
      const lines = chunk.content.split('\n')
      const filtered = type === 'fedcycle-guidance'
        ? lines.filter(line => /^(Next period estimate|Current phase):/.test(line))
        : type === 'profile'
          ? lines.filter(line => /^(Life stage|Usual cycle length|Last period start|Health goals):/.test(line))
          : type === 'reminder'
            ? lines.filter(line => /^(Reminder|Time|Frequency|Active):/.test(line))
            : lines.filter(line => /^(Date|Event|Type):/.test(line))
      return filtered.join(' · ').slice(0, 400)
    })
    return { text: `From your matching records:\n${labels.join('\n')}`, used: matches }
  }
  if (!selected.length && !generic) return null
  const candidates = chunks
    .filter(chunk => ['health-log', 'wellness', 'browser-journal'].includes(chunk.sourceType))
    .sort((a, b) => (b.sourceDate?.getTime() ?? 0) - (a.sourceDate?.getTime() ?? 0))
  const chosen: Array<{ chunk: RetrievedKnowledge; line: string; value?: number }> = []
  for (const chunk of candidates) {
    const lines = chunk.content.split('\n')
    const relevant = selected.length ? lines.filter(line => selected.some(field => line.startsWith(field + ':')))
      : lines.filter(line => /^(Mood|Energy|Sleep|Stress|Pain):/.test(line))
    const meaningful = relevant.filter(line => !/not recorded|none recorded/i.test(line))
    if (!meaningful.length) continue
    const line = meaningful.map(value => value.slice(0, 160)).join(' · ')
    const number = meaningful.length === 1 ? Number(meaningful[0].match(/:\s*(-?\d+(?:\.\d+)?)/)?.[1] ?? NaN) : NaN
    chosen.push({ chunk, line, ...(Number.isFinite(number) ? { value: number } : {}) })

  }
  if (!chosen.length) return { text: 'I could not find matching entries. Add a check-in or try another date range.', used: [] }
  const lines = chosen.slice(0, 4).map(item => `${item.chunk.sourceDate?.toISOString().slice(0, 10) ?? item.chunk.title} — ${item.line}`)
  const values = selected.length === 1 && ['Sleep', 'Stress', 'Pain', 'Mood', 'Energy', 'Water', 'Weight', 'Meditation'].includes(selected[0])
    ? chosen.flatMap(item => item.value === undefined ? [] : [item.value])
    : []
  let trend = ''
  if (/\b(trends?|patterns?|compare|average|change)\b/i.test(message) && values.length > 1) {
    const average = (items: number[]) => (items.reduce((a, b) => a + b, 0) / items.length).toFixed(1)
    const unit = browserJournal && selected[0] === 'Sleep' ? ' hours'
      : browserJournal && ['Mood', 'Energy'].includes(selected[0]) ? ' out of 5' : ''
    trend = `\nAcross these ${values.length} entries, the average was ${average(values)}${unit}.`
    if (/\b(trends?|patterns?|compare|change)\b/i.test(message) && values.length >= 4) {
      const half = Math.floor(values.length / 2)
      trend += ` The newer ${half} averaged ${average(values.slice(0, half))} and the older ${half} averaged ${average(values.slice(-half))}.`
    }
  }
  return { text: `From your matching entries:\n${lines.join('\n')}${trend}`, used: chosen.slice(0, 4).map(item => item.chunk) }
}
