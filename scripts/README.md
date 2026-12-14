# Maintenance scripts

One-off data checks and backfills. Run from the project root so they can read `.env.local`:

```powershell
node scripts/verify-phase2.mjs <email> <password>
node scripts/verify-phase3.mjs <adminEmail> <adminPassword> <trainerEmail> <trainerPassword>
node scripts/test-all-roles.mjs <email> <password> [role]
node scripts/test-supabase.mjs
```

Some scripts (`backfill-passed.mjs`, `fix-quiz-answers.mjs`) use credentials from `.env.local` (`TEST_EMAIL` / `TEST_PASSWORD` or `VITE_*`). Do not run them against production data without reviewing what they change.

## Reset a trainee to a fresh state

The anon key has no delete rights on quiz attempts or module progress, so this runs as SQL. Open `reset-trainee-progress.sql` in the Supabase SQL editor, change the email at the top if needed, and run the whole file. It deletes that trainee's attempts, saved answers and module progress, clears per-user video state, and keeps the profile and enrollment.
