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

## Reset a trainee to a fresh state

The anon key has no delete rights on quiz attempts or module progress, so this
one runs as SQL. Open `reset-trainee-progress.sql` in the Supabase SQL editor,
change the email at the top if needed, and run the whole file. It deletes that
trainee's attempts, saved answers and module progress, clears the per-user video
state, and keeps the profile and enrollment.

