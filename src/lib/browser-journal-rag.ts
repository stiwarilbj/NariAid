import type { BrowserJournal } from '@/lib/browser-journal'
import type { RetrievedKnowledge } from '@/lib/rag'
import { isGeneralRecordQuery, localEmbedding, localRelevance, requestedDateRange } from '@/lib/retrieval-local'

// The saved browser journal is the source of truth. Build its search index on
// demand so edits and deletions never leave a second copy of journal text.
export function searchBrowserJournal(journal: BrowserJournal, query: string): RetrievedKnowledge[] {
  const range = requestedDateRange(query)
  const general = isGeneralRecordQuery(query)
  const queryVector = localEmbedding(query)
  const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()
  return journal.entries.flatMap(entry => {
    if (range && (entry.date < range.start || entry.date > range.end)) return []
    const sourceDate = new Date(entry.date + 'T12:00:00Z')
    const title = 'Journal check-in, ' + entry.date
    const content = [
      'Date: ' + entry.date,
      'Mood: ' + entry.mood + '/5',
      ...(entry.energy === null ? [] : ['Energy: ' + entry.energy + '/5']),
      ...(entry.sleep === null ? [] : ['Sleep: ' + entry.sleep + ' hours']),
      ...(entry.symptoms ? ['Symptoms: ' + oneLine(entry.symptoms)] : []),
      ...(entry.notes ? ['Notes: ' + oneLine(entry.notes)] : []),
      'Period: ' + (entry.period ? 'logged' : 'not logged'),
    ].join('\n')
    const lexical = localRelevance(query, title, content, 0, sourceDate)
    if (!lexical && !general) return []
    let similarity = 0
    if (lexical) {
      const vector = localEmbedding(title + '\n' + content)
      similarity = vector.reduce((sum, value, index) => sum + value * queryVector[index], 0)
    }
    const score = lexical
      ? localRelevance(query, title, content, similarity, sourceDate)
      : 0.1
    return [{ id: entry.date, sourceType: 'browser-journal', sourceDate, title, content, metadata: null, score }]
  }).sort((a, b) => b.score - a.score || b.sourceDate.getTime() - a.sourceDate.getTime())
}
