# NariAid

A private cycle and wellness journal with daily check-ins, a cycle calendar, and mood insights.

**[Open NariAid on GitHub Pages](https://stiwarilbj.github.io/NariAid/)**

The journal works without an account. Entries stay in your browser. Use **Privacy** to export, import, or erase them. Browser storage can be cleared, so keep a backup if needed.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To preview only the static Pages site, run

```bash
python3 -m http.server 8080 --directory site
```

Then open `http://localhost:8080`.

## Optional cloud sign-in

The Next.js server supports Google sign-in and PostgreSQL storage. Copy
`.env.example` to `.env` and set `DATABASE_URL`, `NEXTAUTH_SECRET`,
`NEXTAUTH_URL`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`.
`GEMINI_API_KEY` enables optional cloud AI responses.

Create a **Web application** OAuth client in the
[Google Cloud console](https://console.cloud.google.com/apis/credentials).
For local development, register
`http://localhost:3000/api/auth/callback/google` as an authorized redirect URI.
For production, register the equivalent HTTPS URL and set `NEXTAUTH_URL` to
your public origin.

For a new development database, run

```bash
npm run db:setup
npm run rag:backfill
```

Restart the server after changing environment values. Keep credentials out of Git.
The Pages sign-in link opens the separate
[cloud workspace](https://nari-aid.vercel.app). Local entries do not transfer
automatically.

## Deployment

GitHub Actions publishes `site/` to GitHub Pages when it changes. The cloud app
requires a server and database. Set the environment values on your hosting
provider and run the production database migration before deploying.

NariAid is for personal tracking and information. It does not diagnose conditions
or provide emergency care.
