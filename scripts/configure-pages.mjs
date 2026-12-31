import { writeFile } from 'node:fs/promises';

const googleClientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
if (googleClientId && !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(googleClientId)) {
  throw new Error('GOOGLE_OAUTH_CLIENT_ID must be a Google OAuth web client ID.');
}
const config = '// Public configuration generated for GitHub Pages.\n' +
  'window.NARI_AID_CONFIG = ' + JSON.stringify({ googleClientId }) + ';\n';
await writeFile(new URL('../site/config.js', import.meta.url), config);
console.log(googleClientId ? 'Google sign-in configured.' : 'Google sign-in is not configured. Local mode remains available.');
