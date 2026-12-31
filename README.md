[**Open NariAid**](https://stiwarilbj.github.io/NariAid/)

# NariAid

Track your cycle, mood and wellness in a private journal. Ask Nari helps you explore patterns in your entries.

The website works without an account. The full app adds Google sign-in and optional cloud sync.

## Run locally

```bash
npm install
cp .env.example .env
```

Add your PostgreSQL connection to `DATABASE_URL`. The database needs pgvector. For a new database, run

```bash
npm run db:setup
npm run db:check
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Optional setup

For Google sign-in, fill in the `NEXTAUTH` and `GOOGLE_CLIENT` settings in `.env`. Set your Google OAuth callback to `/api/auth/callback/google` on your app’s origin.

Ask Nari works without an API key. For optional Gemini education, see the server settings in `.env.example` and check [Google’s terms](https://ai.google.dev/gemini-api/terms) before enabling it.
