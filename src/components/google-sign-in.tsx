'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'

export default function GoogleSignIn({ callbackUrl = '/' }: { callbackUrl?: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  async function handleSignIn() {
    setPending(true)
    setError(false)
    try {
      await signIn('google', { callbackUrl })
    } catch {
      setError(true)
      setPending(false)
    }
  }
  return (
    <>
      <button type="button" disabled={pending} onClick={handleSignIn}
        className="mt-5 w-full rounded-lg bg-[#963c5a] px-4 py-3 font-semibold text-white disabled:opacity-60">
        {pending ? 'Opening Google…' : 'Continue with Google'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm">Could not open Google sign-in. Please try again.</p>}
    </>
  )
}
