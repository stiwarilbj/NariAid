# NariAid

A private cycle and wellness journal with a calendar, insights and Ask Nari.

**[Open NariAid on GitHub Pages](https://stiwarilbj.github.io/NariAid/)**

Pages works without an account. Ask Nari searches your current browser journal locally. Use **Privacy** to export, import or erase entries. Browser storage can be cleared, so keep a backup.

## Run the full app

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. Set `DATABASE_URL` to PostgreSQL with pgvector support, then initialize a new development database with `npm run db:setup`. For an existing database, review and apply the appropriate migrations first. `npm run rag:backfill` rebuilds the local retrieval index.

Google sign-in is optional. Set `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable it. Register `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI for local development. Cloud and browser journals remain separate.

## AI and deployment

The server retrieves private records locally. For generated answers grounded in those records, install a local model in [Ollama](https://docs.ollama.com/api/chat) and set `OLLAMA_LOCAL_MODEL` to its installed model name. Run Ollama with `OLLAMA_NO_CLOUD=1` to disable its cloud features. The server connects to `127.0.0.1:11434` and falls back to local summaries if Ollama is unavailable.

Optional Gemini calls receive only predefined general education prompts. They never receive journal entries, questions or chat history. Pages has no server and uses local retrieval only.

The model list uses free-tier-capable Gemini models. Free quotas and prices can change, and a billed Google project can incur charges. Use an unbilled project for free usage. Set `GEMINI_API_KEY` only on the server. Enable `GEMINI_FREE_TIER_ELIGIBLE_DEPLOYMENT=true` only when the deployment is adult-only and restricted to supported regions outside the EEA, Switzerland and UK. Google requires paid services in those regions and prohibits API clients likely to be accessed by minors. Leave the setting off for the general-audience app. Users must also opt in to general education in Settings.

See [Google’s pricing](https://ai.google.dev/gemini-api/docs/pricing) and [API terms](https://ai.google.dev/gemini-api/terms). Keep secrets out of Git.

GitHub Actions publishes `site/` to Pages. The full Next.js app needs a server and PostgreSQL. NariAid provides tracking information and cannot diagnose conditions or provide emergency care.
