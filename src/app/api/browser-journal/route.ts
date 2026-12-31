import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { db } from '@/lib/db'
import { isUnauthorized, requireUserId } from '@/lib/auth'
import { browserJournalSchema } from '@/lib/browser-journal'

export const dynamic = 'force-dynamic'
const update = z.object({ revision: z.number().int().min(0), payload: browserJournalSchema }).strict()
const headers = { 'Cache-Control': 'no-store, private' }

export async function GET() {
  try {
    const userId = await requireUserId()
    const saved = await db.browserJournal.findUnique({ where: { userId } })
    return NextResponse.json({ payload: saved?.payload ?? null, revision: saved?.revision ?? 0, updatedAt: saved?.updatedAt ?? null }, { headers })
  } catch (error) {
    return NextResponse.json({ error: isUnauthorized(error) ? 'Sign in required' : 'Could not load journal' }, { status: isUnauthorized(error) ? 401 : 500, headers })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const expected = new URL(process.env.NEXTAUTH_URL || req.url).origin
    if (req.headers.get('origin') !== expected || !req.headers.get('content-type')?.startsWith('application/json')) {
      return NextResponse.json({ error: 'Invalid request origin' }, { status: 403, headers })
    }
    const userId = await requireUserId()
    if (Number(req.headers.get('content-length') || 0) > 4000000) {
      return NextResponse.json({ error: 'Journal is too large' }, { status: 413, headers })
    }
    const body = await req.text()
    if (Buffer.byteLength(body, 'utf8') > 4000000) return NextResponse.json({ error: 'Journal is too large' }, { status: 413, headers })
    let json: unknown
    try { json = JSON.parse(body) } catch { return NextResponse.json({ error: 'Invalid journal' }, { status: 400, headers }) }
    const parsed = update.safeParse(json)
    if (!parsed.success) return NextResponse.json({ error: 'Invalid journal' }, { status: 400, headers })
    const { revision, payload } = parsed.data
    if (revision === 0) {
      try {
        const saved = await db.browserJournal.create({ data: { userId, payload: payload as Prisma.InputJsonValue } })
        return NextResponse.json({ revision: saved.revision, updatedAt: saved.updatedAt }, { headers })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return NextResponse.json({ error: 'Cloud journal changed. Load it before saving.' }, { status: 409, headers })
        }
        throw error
      }
    }
    const result = await db.browserJournal.updateMany({
      where: { userId, revision },
      data: { payload: payload as Prisma.InputJsonValue, revision: { increment: 1 } },
    })
    if (!result.count) return NextResponse.json({ error: 'Cloud journal changed. Load it before saving.' }, { status: 409, headers })
    return NextResponse.json({ revision: revision + 1 }, { headers })
  } catch (error) {
    return NextResponse.json({ error: isUnauthorized(error) ? 'Sign in required' : 'Could not save journal' }, { status: isUnauthorized(error) ? 401 : 500, headers })
  }
}
