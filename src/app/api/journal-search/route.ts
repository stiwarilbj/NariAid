import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUnauthorized, requireUserId } from '@/lib/auth'
import { db } from '@/lib/db'
import { browserJournalSchema } from '@/lib/browser-journal'
import { searchBrowserJournal } from '@/lib/browser-journal-rag'
import { groundedResponse, urgentGuidance } from '@/lib/grounded-chat'

export const dynamic = 'force-dynamic'
const requestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  revision: z.number().int().min(1),
}).strict()
const headers = { 'Cache-Control': 'no-store, private' }

export async function POST(req: NextRequest) {
  try {
    const origin = new URL(process.env.NEXTAUTH_URL || req.url).origin
    if (req.headers.get('origin') !== origin || !req.headers.get('content-type')?.startsWith('application/json')) {
      return NextResponse.json({ error: 'Invalid request origin' }, { status: 403, headers })
    }
    const userId = await requireUserId()
    if (Number(req.headers.get('content-length') || 0) > 8000) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413, headers })
    }
    const body = requestSchema.safeParse(await req.json().catch(() => null))
    if (!body.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers })
    const saved = await db.browserJournal.findUnique({ where: { userId }, select: { payload: true, revision: true } })
    if (!saved || saved.revision !== body.data.revision) {
      return NextResponse.json({ error: 'Journal changed' }, { status: 409, headers })
    }
    const journal = browserJournalSchema.safeParse(saved.payload)
    if (!journal.success) return NextResponse.json({ error: 'Invalid saved journal' }, { status: 500, headers })
    const urgent = urgentGuidance(body.data.question)
    const answer = urgent ? { text: urgent, used: [] } :
      groundedResponse(body.data.question, searchBrowserJournal(journal.data, body.data.question))
    return NextResponse.json({
      answer: answer ? {
        text: answer.text,
        sources: answer.used.map(chunk => chunk.sourceDate?.toISOString().slice(0, 10)).filter(Boolean),
      } : null,
    }, { headers })
  } catch (error) {
    return NextResponse.json({ error: isUnauthorized(error) ? 'Sign in required' : 'Journal search unavailable' }, {
      status: isUnauthorized(error) ? 401 : 500, headers,
    })
  }
}
