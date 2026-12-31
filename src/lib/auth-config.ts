// These values are checked on the server only. Google credentials never enter the browser bundle.
export function isGoogleSignInConfigured() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NEXTAUTH_SECRET, DATABASE_URL } = process.env
  if (!GOOGLE_CLIENT_ID?.endsWith('.apps.googleusercontent.com') ||
      !GOOGLE_CLIENT_SECRET || !NEXTAUTH_SECRET ||
      NEXTAUTH_SECRET === 'generate-a-random-32-byte-secret' || !DATABASE_URL) return false
  try {
    const database = new URL(DATABASE_URL)
    return ['postgres:', 'postgresql:'].includes(database.protocol) &&
      Boolean(database.hostname) && database.hostname.toLowerCase() !== 'host'
  } catch {
    return false
  }
}
