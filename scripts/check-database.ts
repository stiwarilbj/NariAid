import { db } from '../src/lib/db'

async function main() {
  const [status] = await db.$queryRaw<Array<{
    vector: boolean
    tables: boolean
    search: boolean
  }>>`
    SELECT
      EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS vector,
      to_regclass('public."AppUser"') IS NOT NULL AND
      to_regclass('public."HealthLog"') IS NOT NULL AND
      to_regclass('public."HealthKnowledgeChunk"') IS NOT NULL AND
      to_regclass('public."BrowserJournal"') IS NOT NULL AS tables,
      EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'search_health_knowledge'
        AND pronamespace = 'public'::regnamespace) AS search
  `
  console.log('PostgreSQL connection OK')
  console.log('pgvector:', status.vector ? 'ready' : 'missing')
  console.log('Application tables:', status.tables ? 'ready' : 'missing')
  console.log('RAG search function:', status.search ? 'ready' : 'missing')
  if (!status.vector || !status.tables || !status.search) {
    console.error('Review database migrations before using the hosted app.')
    process.exitCode = 1
    return
  }
  const [probe] = await db.$queryRaw<Array<{ distance: number }>>`
    SELECT ('[1,0,0]'::vector <=> '[1,0,0]'::vector) AS distance
  `
  if (probe.distance !== 0) throw new Error('Unexpected vector result')
  console.log('Vector similarity query OK')
}

main().catch(() => {
  console.error('Database check failed. Check DATABASE_URL, connectivity and pgvector availability.')
  process.exitCode = 1
}).finally(() => db.$disconnect())
