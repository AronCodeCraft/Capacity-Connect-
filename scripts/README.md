# Maintenance scripts

These are one-off data checks and backfills that were originally in the repo
root. Run them from the project root so they can read `.env.local`:

```powershell
node scripts/backfill-passed.mjs
node scripts/fix-quiz-answers.mjs
node scripts/test-all-roles.mjs
```

They use the public Supabase URL and publishable key from `.env.local` and sign
in with the demo accounts. Do not run them against production data without
reviewing what they change.
