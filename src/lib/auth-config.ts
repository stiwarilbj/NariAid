// Server-only configuration checks.
export function isGoogleSignInConfigured() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NEXTAUTH_SECRET, NEXTAUTH_URL, DATABASE_URL } = process.env
  if (!GOOGLE_CLIENT_ID?.endsWith('.apps.googleusercontent.com') || !GOOGLE_CLIENT_SECRET ||
      !NEXTAUTH_SECRET || NEXTAUTH_SECRET.length < 32 || !NEXTAUTH_URL || !DATABASE_URL) return false
  try {
    const database = new URL(DATABASE_URL)
    const auth = new URL(NEXTAUTH_URL)
    return ['postgres:', 'postgresql:'].includes(database.protocol) &&
      Boolean(database.hostname) && database.hostname.toLowerCase() !== 'host' &&
      (auth.protocol === 'https:' || (auth.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(auth.hostname))) &&
      !auth.username && !auth.password && ['/', '/api/auth'].includes(auth.pathname)
  } catch {
    return false
  }
}
