import Link from 'next/link'
import { isGoogleSignInConfigured } from '@/lib/auth-config'
import GoogleSignIn from '@/components/google-sign-in'

export const dynamic = 'force-dynamic'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const configured = isGoogleSignInConfigured()
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf7f4] px-5 py-10 text-[#30232c]">
      <section className="w-full max-w-md rounded-2xl border border-[#dfd3d2] bg-[#fffdfb] p-7">
        <h1 className="font-serif text-3xl font-bold">Sign in to NariAid</h1>
        <p className="mt-3 text-sm leading-relaxed">Google sign-in opens your cloud workspace. Entries in your local journal stay in this browser and are not transferred automatically.</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-[#f3dfdf] p-3 text-sm">Sign-in could not be completed. Please try again or continue with your local journal.</p>}
        {configured ? (
          <GoogleSignIn />
        ) : (
          <div className="mt-5">
            <p className="text-sm">Google sign-in is not configured on this server. You can open the hosted NariAid sign-in page.</p>
            <a className="mt-3 block rounded-lg bg-[#963c5a] px-4 py-3 text-center font-semibold text-white" href="https://nari-aid.vercel.app/api/auth/signin">
              Open hosted sign-in
            </a>
          </div>
        )}
        <Link className="mt-5 inline-block text-sm font-semibold text-[#963c5a] underline" href="/local/index.html">Continue with local journal</Link>
      </section>
    </main>
  )
}
