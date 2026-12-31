// Server-only. The key is never returned to a browser.
export function configuredGeminiKey() {
  const value = String(process.env.GEMINI_API_KEY ?? '').trim()
  return process.env.GEMINI_FREE_TIER_ELIGIBLE_DEPLOYMENT === 'true' &&
    value && value !== 'your_actual_api_key_here' ? value : ''
}
