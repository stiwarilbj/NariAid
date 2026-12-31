import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const dynamic = 'force-dynamic'

const types: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'assistant.js': 'text/javascript; charset=utf-8',
  'mark.svg': 'image/svg+xml',
}

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params
  if (!Object.hasOwn(types, asset)) return new Response('Not found', { status: 404 })
  try {
    let content = await readFile(path.join(process.cwd(), 'site', asset), 'utf8')
    if (asset === 'index.html') {
      content = content.replace(
        '<meta name="nariaid-signin" content="https://nari-aid.vercel.app/api/auth/signin">',
        '<meta name="nariaid-signin" content="/signin">',
      )
    }
    return new Response(content, {
      headers: { 'Content-Type': types[asset], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}
