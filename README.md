# NariAid

**[Open NariAid website](https://stiwarilbj.github.io/NariAid/)**

A private cycle and wellness journal with a calendar, insights and Ask Nari.

Pages works without an account. Ask Nari searches your browser journal locally. Use **Privacy** to export, import or erase entries. To sync across devices, sign in on the hosted app and choose **Save to cloud** or **Load cloud journal** in Privacy. On Pages, export a backup first and import it in the hosted journal. Sync is opt-in and detects conflicting updates.

## Run the full app

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. Set `DATABASE_URL` to a PostgreSQL database with pgvector support. For a new database, run `npm run db:setup` to apply migrations. For an existing database, back it up and review its migration history before applying `npm run db:deploy`. Databases previously initialized with `db push` need to be baselined with Prisma Migrate before deployment. Run `npm run db:check` to verify connectivity, tables and vector search. Run `npm run rag:backfill` to index existing dashboard records.

Google sign-in is optional. Set `NEXTAUTH_SECRET` to a random secret of at least 32 characters, `NEXTAUTH_URL` to the public origin, and `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to a Google Web application OAuth client. Register `http://localhost:3000/api/auth/callback/google` for local development and `https://YOUR-HOST/api/auth/callback/google` for production. Keep credentials in server environment settings. After updating them, redeploy. The full dashboard and browser journal store their entries separately.

## AI and deployment

The server retrieves private records locally. Synced browser journals are searched from the saved database journal on demand. Unsynced journals and GitHub Pages use browser-only search. Retrieval needs no API key. For generated dashboard answers grounded in records, install a local model in [Ollama](https://docs.ollama.com/api/chat) and set `OLLAMA_LOCAL_MODEL` to its installed model name. Run Ollama with `OLLAMA_NO_CLOUD=1` to disable its cloud features. The server connects to `127.0.0.1:11434` and falls back to local summaries if Ollama is unavailable.

Optional Gemini calls receive only predefined general education prompts. They never receive journal entries, questions or chat history. Pages has no server and uses local retrieval only.

The model list uses free-tier-capable Gemini models. Free quotas and prices can change, and a billed Google project can incur charges. Use an unbilled project for free usage. Set `GEMINI_API_KEY` only on the server. Enable `GEMINI_FREE_TIER_ELIGIBLE_DEPLOYMENT=true` only when the deployment is adult-only and restricted to supported regions outside the EEA, Switzerland and UK. Google requires paid services in those regions and prohibits API clients likely to be accessed by minors. Leave the setting off for the general-audience app. Users must also opt in to general education in Settings.

For optional Gemini setup, put `GEMINI_API_KEY` in your server’s `.env.local` or hosting environment settings. Never put it in `site/` or commit it. See [Google’s pricing](https://ai.google.dev/gemini-api/docs/pricing) and [API terms](https://ai.google.dev/gemini-api/terms). Keep secrets out of Git.

GitHub Actions publishes `site/` to Pages. The full Next.js app needs a server and PostgreSQL. NariAid provides tracking information and cannot diagnose conditions or provide emergency care.
