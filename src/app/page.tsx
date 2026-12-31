import { redirect } from 'next/navigation'
import CloudApp from '@/components/nariaid/cloud-app'
import { auth } from '@/lib/auth'
import { isGoogleSignInConfigured } from '@/lib/auth-config'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const session = isGoogleSignInConfigured() ? await auth() : null
  if (!session?.user?.id) redirect('/local/index.html')
  return <CloudApp />
}
