import NextAuth from 'next-auth'
import { NextRequest, NextResponse } from 'next/server'
import { authOptions } from '@/lib/auth'
import { getAuthReadiness } from '@/lib/auth-readiness'

const nextAuth = NextAuth(authOptions)

async function handler(req: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  const [action, provider] = (await context.params).nextauth
  if ((action === 'signin' || action === 'callback') && provider === 'google') {
    const readiness = await getAuthReadiness()
    if (readiness !== 'ready') {
      const url = new URL('/signin?error=Configuration', process.env.NEXTAUTH_URL || req.url)
      if (req.method === 'POST') return NextResponse.json({ url: url.toString() }, { status: 503 })
      return NextResponse.redirect(url)
    }
  }
  return nextAuth(req, context as never)
}

export { handler as GET, handler as POST }
