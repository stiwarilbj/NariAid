import { isGoogleSignInConfigured } from '@/lib/auth-config'
import { db } from '@/lib/db'

export type AuthReadiness = 'unconfigured' | 'database-unavailable' | 'schema-unavailable' | 'ready'

export async function getAuthReadiness(): Promise<AuthReadiness> {
  if (!isGoogleSignInConfigured()) return 'unconfigured'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const rows = await Promise.race([
      db.$queryRaw<Array<{ ready: boolean }>>`SELECT
        to_regclass('public."AppUser"') IS NOT NULL AND
        to_regclass('public."BrowserJournal"') IS NOT NULL AND
        to_regclass('public."HealthKnowledgeChunk"') IS NOT NULL AS ready`,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Database timeout')), 4000) }),
    ])
    return rows[0]?.ready ? 'ready' : 'schema-unavailable'
  } catch {
    return 'database-unavailable'
  } finally {
    if (timer) clearTimeout(timer)
  }
}
