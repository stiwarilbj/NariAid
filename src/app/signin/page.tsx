import { getAuthReadiness } from '@/lib/auth-readiness'
import GoogleSignIn from '@/components/google-sign-in'

export const dynamic = 'force-dynamic'

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>
}) {
  const { error, callbackUrl } = await searchParams
  const readiness = await getAuthReadiness()
  let destination = '/'
  try {
    const origin = new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').origin
    const target = new URL(callbackUrl || '/', origin)
    if (target.origin === origin && target.pathname === '/local/index.html' && !target.search && !target.hash) {
      destination = '/local/index.html'
    }
  } catch {}
  const messages = {
    unconfigured: 'Google sign-in is not configured on this server.',
    'database-unavailable': 'The database is temporarily unavailable. Please try again later.',
    'schema-unavailable': 'The database needs its NariAid migrations before sign-in can be used.',
    ready: '',
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf7f4] px-5 py-10 text-[#30232c]">
      <section className="w-full max-w-md rounded-2xl border border-[#dfd3d2] bg-[#fffdfb] p-7">
        <h1 className="font-serif text-3xl font-bold">Sign in to NariAid</h1>
        <p className="mt-3 text-sm leading-relaxed">Sign in to save your journal to your account and access it on other devices. You can also keep using the local journal.</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-[#f3dfdf] p-3 text-sm">Sign-in could not be completed. Please try again.</p>}
        {readiness === 'ready' ? <div className="mt-5"><GoogleSignIn callbackUrl={destination} /></div> :
          <p role="status" className="mt-5 rounded-lg bg-[#f3dfdf] p-3 text-sm">{messages[readiness]}</p>}
        <a className="mt-5 inline-block text-sm font-semibold text-[#963c5a] underline" href="/local/index.html">Continue with local journal</a>
      </section>
    </main>
  )
}
