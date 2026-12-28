# Capacity Connect — New Team Member Onboarding & Jury Presentation Guide

Written so someone joining the team can understand the real system quickly and explain it confidently to evaluators/jury members.

**Ground rule for the jury:** Always say what is actually built. When something is only partially wired or not built yet, say so plainly and explain what *does* work. Never claim live database numbers you have not just checked on screen.

---

## 1. The 60-second explanation ("What is Capacity Connect?")

> **Capacity Connect is a workplace training web application — an LMS (Learning Management System).**
> It has three separate portals for three kinds of users:
> - **Admin** — manages user accounts, courses, enrolments, organisation-wide reports, notifications, and settings.
> - **Trainer** — runs their assigned courses, creates quizzes and assignments, grades submissions against rubrics, and tracks trainee progress.
> - **Trainee (learner)** — studies course modules (video, reading, downloadable materials), takes timed quizzes, submits assignments, tracks progress, and earns verifiable certificates.
>
> The frontend is built with **React, TypeScript, Vite and Tailwind CSS**. It is a **PWA (Progressive Web App)** — meaning it can be installed on a phone or computer like an app, and it opens an offline app shell when the internet drops.
>
> There is **no custom Express/Node server**. Instead we use **Supabase** as our backend platform: a managed **PostgreSQL** database, **Supabase Auth** for login, **Supabase Storage** for files, **Supabase Realtime** for live notifications, and **Supabase Edge Functions** for privileged operations like creating user accounts safely.
>
> The most important design idea is **security at the database level**: the browser only holds a public "anon" key, and Postgres enforces Row Level Security (RLS) plus server-side RPC functions so users can never read other people's private data or cheat on quiz grading.

**Live production URL:** https://capacity-connect-indol-nine.vercel.app/
- Visiting `/` redirects to `/auth/sign-in`. There is no public marketing landing page.
- Public pages (no login needed): sign-in, password reset pages, and **certificate verification** at `/verify/<certificateNumber>`.

---

## 2. Who uses it — the 3 roles and portals

Role and route access are controlled by `RequireRole` (`src/components/auth/RequireRole.tsx`) on the frontend and by Postgres RLS on the backend.

| Portal | Base URL | What this role does in the real app |
|---|---|---|
| **Admin** | `/admin` | **Dashboard** (live KPIs), **Users** (search/filter, change role, activate/deactivate accounts, create one user or bulk-import CSV, auto-enrols new trainees into the default course), **Courses** (create draft, edit, duplicate, delete, publish, assign trainer, open course studio), **Reports** (6 tabs: Overview, Courses, Trainers, Trainees, Quizzes, Cohorts; date-range presets; custom SVG trend charts; CSV export), **Notifications** (inbox + broadcast announcements + preferences), **Settings** (feedback form URL, support email, portal config from `portal_settings`), **Profile** (name, avatar photo editor). Also inside Course Editor tabs: **Cohorts**, **Certificates** (template editor + issue certificate), and **SCORM Import**. |
| **Trainer** | `/trainer` | **Dashboard** (teaching overview), **Courses** (sees own assigned courses; can open and edit them in the shared Course Editor; other courses are read-only), **Assignments** (create/edit assignments with custom rubric criteria, pass %, due date; publish or close), **Submissions** (review trainee text/file submissions, download files via signed URLs, score each rubric criterion, give feedback, release grades), **Assessments** (list quizzes, create quizzes with questions/options/answer keys/time limit/pass mark via Create Quiz, inspect quiz attempt results and filter by course/date), **Trainees** (monitor learner progress, attempts and averages), **Notifications**, **Profile**. |
| **Trainee** | `/trainee` | **Dashboard** (continue learning, due modules), **Courses** (enrolled courses, module/quiz counts, continue link), **Module Viewer** (video from YouTube/Vimeo/Loom or uploaded file, sanitized Markdown reading, downloadable attachments, fixed or enrolment-relative due dates, Previous/Next stepper with prerequisite lock), **Module Quiz** (timed, autosaves answers, server-graded, retakes allowed), **Final Quiz** (unlocked by the course completion rule), **Course Results** (score, pass/fail, review correct answers *after* submitting, link to Google Forms feedback), **Assignments** (view instructions/rubric, submit text or upload file, see late flag and released grades/feedback), **Progress** (module pass progress), **Results** (attempt history), **Certificates** (view, verify link, copy link, download PDF if stored or print certificate with QR code), **Notifications**, **Profile**. |

**Mobile layout:** Each portal also has a 5-tab bottom navigation bar (`src/lib/navigation.ts` → `mobileNav`), with desktop-style tables turning into stacked cards on small screens. Mobile header has its own search, notification bell (with live badge), and sign-out.

**Important evolution to understand:**
`course_content.md` (the original prototype brief) said *"only one course"* and *"the Trainer does not create courses or quizzes."* That was the initial prototype scope. The shipped codebase later added **full course authoring for admins and assigned trainers**, assignments with rubric grading, cohorts, certificates, SCORM import, notifications, and advanced reports. For current feature questions, trust the code — not the early restrictions in `course_content.md`.

---

## 3. Big-picture architecture (draw this on a whiteboard for the jury)

```
                     Browser (React + TypeScript SPA, installable PWA)
   ┌─────────────────────────────┬─────────────────────────────┐
   │  /admin        /trainer     │  /trainee                   │
   │  Admin pages   Trainer pages│  Trainee pages              │
   └──────────────┴─────────────┴──────────────┬──────────────┘
                  Shared UI components + Tailwind tokens (src/components)
                  AuthProvider / RequireRole guards (src/lib/authContext.tsx)
                                      │
                     @supabase/supabase-js client (src/lib/supabase.ts)
                     Public anon key + logged-in user's JWT
                     Session stored per browser tab (sessionStorage)
                                      │
                                      ▼
   ┌──────────────────────────────────────────────────────────────────────────┐
   │                            SUPABASE PLATFORM                             │
   │                                                                          │
   │  Auth (email/password, password reset, optional Microsoft Azure OAuth)   │
   │     │ creates user in auth.users                                         │
   │     ▼ trigger auto-creates public.profiles row                           │
   │  PostgreSQL Database — 25 tables, RLS enabled on ALL of them             │
   │     • Direct table reads (SELECT) governed by RLS policies               │
   │     • 25 RPC functions called by frontend (SECURITY DEFINER)             │
   │     • Private question_keys table (no client access at all)              │
   │     • 3 database triggers (profile creation, role guard, notif prefs)    │
   │  Storage — private buckets with time-limited signed URLs + public images │
   │  Realtime — WebSocket push of new/updated notifications                  │
   │  Edge Functions (Deno/TypeScript) — create-user (server-side admin API)   │
   └──────────────────────────────────────────────────────────────────────────┘
                                      ▲
   Hosting & Delivery: Vercel (static hosting, SPA rewrite, security headers)
   CI/CD: GitHub Actions (typecheck + lint → build → Vercel preview/prod deploy)
```

**Simple words for "RPC":** RPC means *Remote Procedure Call*. In our project it is a pre-written PostgreSQL function stored in the database. Instead of letting the browser directly edit sensitive tables like quiz attempts or grades, the browser calls a named function (for example `submit_quiz_attempt`) and the database runs trusted logic on the server.

**Simple words for "SECURITY DEFINER":** A normal function runs with the permissions of the person calling it. A `SECURITY DEFINER` function runs with the permissions of the database owner who created it — which lets `submit_quiz_attempt` read the private answer keys and write scores even though learners themselves are forbidden from touching `question_keys` directly. Every security-definer function also pins `search_path = public` for safety.

**Simple words for "RLS (Row Level Security)":** Rules inside PostgreSQL on each table that say *which rows* a logged-in user is allowed to select, insert, update or delete — for example, "a trainee can only read their own quiz attempts, while staff can read their students' attempts." Even if someone bypasses our React UI and calls the database API directly with curl, RLS still blocks them.

---

## 4. Frontend tools and exactly how each is used

### 4.1 Packages in `package.json`

| Tool / Library | Version | What it is in simple terms | How Capacity Connect actually uses it |
|---|---|---|---|
| **React + React DOM** | `^19.3.1` | Library for building UI out of reusable components | Whole app UI (`src/main.tsx` mounts `<App />` in `StrictMode`; pages in `src/pages/`, reusable cards/buttons/modals/badges/tables/tabs in `src/components/ui/`). |
| **TypeScript** | `~7.0.2` (`tsc -b` in build) | JavaScript with type checking (catches wrong field names/types before running) | Every file in `src` is `.ts` or `.tsx`; typed API wrappers (`quizApi.ts`, `assignmentApi.ts`, `certificates.ts`, `notifications.ts`). `npm run build` runs `tsc -b && vite build`. |
| **Vite** | `^8.4.0` | Fast dev server and production bundler | `npm run dev` for local development with hot reload; `npm run build` produces `dist/`. Config in `vite.config.ts` with `@vitejs/plugin-react` and `@tailwindcss/vite`; dev-only Vite devtools enabled (`apply: 'serve'`). |
| **Tailwind CSS** | `^4.3.5` | Utility-first styling framework (classes like `bg-surface`, `text-h1` right in markup) | Custom theme/design tokens defined in `src/index.css` (`@theme` block from Figma: burgundy brand `#8f1623`, warm ivory backgrounds, Inter font, custom typography classes, layout widths `264px` sidebar / `76px` header). Also holds `@media print` CSS so certificates print cleanly on one page. Token reference: `docs/design-tokens.md`. |
| **React Router DOM** | `^7.18.7` | Switches screens in a single-page app without full page reloads, keeps URLs working | `BrowserRouter`, `Routes`, `Route`, nested routes and `Navigate` redirects in `src/App.tsx`. Route params like `:courseId`, `:moduleId`, `:assignmentId`, `:quizId`, and query params like `?attempt=<id>` on results pages. Wraps protected portals in `RequireRole`. |
| **`@supabase/supabase-js`** | `^2.48.1` | Official JavaScript client for Supabase | Single shared client created in `src/lib/supabase.ts`. Used everywhere for `.from('table').select()/insert()/update()/upsert()/delete()`, `.rpc(...)` function calls, `supabase.auth.*` login/session calls, `supabase.storage.from(bucket).upload/createSignedUrl/getPublicUrl/remove`, and `supabase.channel(...)` Realtime subscriptions. |
| **Lucide React (`lucide-react`)** | `^1.87.0` | Clean outline icon set | Central `Icon` component and `IconName` type in `src/components/ui/Icon.tsx` (used by nav, stat cards, buttons). Direct imports in `NotificationBell.tsx`, `Modal.tsx`, `OfflineIndicator.tsx`, `InstallPrompt.tsx`. |
| **Marked (`marked`)** | `^18.4.0` | Converts Markdown text (`# Heading`, `- bullet`) into HTML | `src/lib/markdown.ts` turns module reading content into HTML so trainers/admins can write rich lesson notes without touching code. Used in the authoring preview (`MarkdownEditor.tsx`) and trainee viewer (`ModuleView.tsx`). |
| **DOMPurify (`dompurify`)** | `^3.5.1` | Sanitizes HTML (strips dangerous `<script>` or event handlers) | Used right alongside `marked` in `src/lib/markdown.ts` so course Markdown can never inject malicious scripts into another user's browser (prevents XSS attacks). |
| **JSZip (`jszip`)** | `^3.10.2` | Reads `.zip` archives inside the browser | `src/lib/scorm.ts` uses dynamic `import('jszip')` (only downloaded when needed) to open an uploaded SCORM `.zip` file and extract `imsmanifest.xml`. |
| **QRCode.react (`qrcode.react`)** | `^4.2.0` | Generates QR codes as SVG images in React | `QRCodeSVG` in `src/components/certificates/CertificatePrintModal.tsx` encodes the public verification URL `/verify/<certificate_number>` onto the printable certificate. |

### 4.2 Built with native browser features (great talking points — we did NOT install heavy libraries for these)

- **Analytics charts:** Hand-built SVG line/bar charts with tooltips in `src/components/analytics/TrendChart.tsx` (used by `AdminReportsV2.tsx`) — no Chart.js or Recharts bundle bloat.
- **Profile photo crop/zoom/frames:** `src/components/profile/AvatarEditor.tsx` uses the HTML5 **`<canvas>`** 2D context (`drawImage`, `translate`, `toBlob`) to crop, zoom, resize to a 400×400 PNG, and overlay decorative frame templates. Used on all three Profile pages.
- **Certificate PDF / printing:** Uses browser **`window.print()`** plus dedicated **`@media print`** rules in `src/index.css` (`CertificatePrintModal.tsx`) — no jsPDF/html2canvas library. If an uploaded certificate PDF already exists in storage (`pdf_url`), the trainee gets a **Download PDF** button instead (opened via a 5-minute signed URL).
- **SCORM manifest parsing:** Browser **`DOMParser`** converts `imsmanifest.xml` into a JSON object (`src/lib/scorm.ts`).
- **State management:** No Redux or Zustand. Uses React Context (`AuthProvider` in `src/lib/authContext.tsx`, `ProfileProvider` in `src/lib/profile.tsx`) plus local page `useState`/`useEffect` with a `cancelled` cleanup flag. Portal settings (like feedback form URL) come from the `portal_settings` database row (`src/lib/portalSettings.ts`), not hardcoded.
- **PWA / offline support:** Hand-written service worker `public/sw.js` and `public/manifest.json`:
  - Installable app name: *Capacity Connect — Skills That Compound*, theme color `#8f1623`, with app shortcuts to My Courses and My Certificates.
  - Page navigation requests use **network-first** (fresh content online, offline fallback page when offline); static assets use **cache-first**.
  - Never intercepts or caches cross-origin Supabase API or font traffic.
  - `InstallPrompt.tsx` shows an install banner on `beforeinstallprompt`; `OfflineIndicator.tsx` shows online/offline status in `AppShell`.
  - **Sign-out hygiene:** `signOut()` (`src/lib/auth.ts`) tells the service worker to clear runtime caches, unregisters service workers, deletes `capacity-*` caches, and signs out locally (`scope: 'local'`) so the next person on a shared computer cannot read the previous user's cached data.
- **Search & UI extras:** `AppSearch.tsx` searches navigation destinations for the current role (keyboard accessible); `/design` route (`src/dev/ComponentGallery.tsx`) is a dev-only component gallery and is not shipped in production mode.

### 4.3 Quality, security headers, CI/CD and hosting

- **Linting:** `oxlint` (`.oxlintrc.json`, enforces React hooks rules). Run with `npm run lint`.
- **Type checking:** `npx tsc --noEmit` (and `tsc -b` in `npm run build`).
- **Tests:** No unit-test framework (no Jest/Vitest/Playwright in dependencies). Verification scripts live in `scripts/` (`verify-phase2.mjs`, `verify-phase3.mjs`, `test-all-roles.mjs`, `test-supabase.mjs`, `fix-quiz-answers.mjs`, `backfill-passed.mjs`) plus manual browser testing.
- **Vercel (`vercel.json`):**
  - SPA rewrite: every path rewrites to `/index.html` so refreshing `/trainee/courses` works.
  - Security headers on all routes: **Content-Security-Policy (CSP)** (allows Supabase HTTPS/WSS, YouTube/Vimeo iframes, Google Fonts), **Strict-Transport-Security (HSTS)**, **X-Content-Type-Options: nosniff**, **X-Frame-Options: DENY** (stops clickjacking), **Referrer-Policy**, **Permissions-Policy** (camera/mic/geolocation off), **COOP/CORP**.
  - Long-term immutable caching for hashed `/assets/...` bundles and `must-revalidate` for `/sw.js`.
  - *(Note: Stripe domains appear in the CSP header allow-list, but Stripe is not installed or used in code.)*
- **GitHub Actions (`.github/workflows/ci.yml`):** Runs on push and pull request to `main` using Node 22:
  1. `lint-typecheck` job: `npm ci` → `npx tsc --noEmit` → `npm run lint`.
  2. `build` job: `npm run build` with GitHub secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, uploads `dist` artifact.
  3. Pull requests deploy a **Vercel preview**; pushes to `main` deploy **Vercel production** (using `amondnet/vercel-action`).

### 4.4 Environment variables

- Frontend only uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (from `.env.local` locally, GitHub secrets/Vercel env in CI/production). `.env.example` documents them.
- `VITE_FEEDBACK_FORM_URL` is listed in `.env` examples as a legacy fallback, but the current frontend code reads `feedback_form_url` from the `portal_settings` table in the database (`src/lib/portalSettings.ts`). Currently configured to a Google Form (`https://forms.gle/vwhHLds9CNvapKnHA`).
- `TEST_EMAIL` / `TEST_PASSWORD` are only for local Node maintenance scripts and are never used by the app.
- Secret `SUPABASE_SERVICE_ROLE_KEY` is **only** in Supabase Edge Function secrets on the server — never in `src/` or `.env.local` frontend variables.

---

## 5. Backend and Supabase — what we use and how

### 5.1 Supabase Client & Authentication

**Client setup (`src/lib/supabase.ts`):**
- Calls `createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)` with `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`.
- **Per-tab session isolation (a standout feature):** Instead of `localStorage` (shared by every tab), Supabase auth storage uses **`sessionStorage`** with a unique per-tab UUID (`capacity-connect-auth-tab-id`) inside the storage key (`sb-<projectRef>-auth-token-tab-<uuid>`).
  - **Why this matters:** Opening Tab 1 as Trainee and Tab 2 as Admin in the *same* browser works without logging each other out. Sessions still survive a page refresh inside the same tab. Supabase's cross-tab broadcast messages are keyed by `storageKey`, so tabs stay independent.

**Auth methods (`src/lib/auth.ts`):**
1. **Email + password:** `supabase.auth.signInWithPassword` (trims/lowercases email, friendly error messages for wrong password vs unconfirmed email). `src/lib/authContext.tsx` listens to `onAuthStateChange` and loads `profiles` (`role`, `full_name`, `is_active`). If account is deactivated (`is_active === false`), missing profile, or invalid role, it signs out locally and blocks access.
2. **Password reset:** `supabase.auth.resetPasswordForEmail` sends an email link to `/auth/set-new-password`; `SetNewPasswordPage.tsx` calls `supabase.auth.updateUser({ password })` then signs out locally so the user logs in fresh.
3. **Microsoft sign-in (Azure OAuth):** `signInWithMicrosoft()` first checks `GET /auth/v1/settings` on the Supabase project to see whether `external.azure` is enabled. Only if enabled does it call `supabase.auth.signInWithOAuth({ provider: 'azure' })`. So the button is provider-gated rather than broken.

### 5.2 Database Tables — 25 tables, RLS enabled on all 25

Migrations live in `supabase/migrations/` (15 ordered SQL files from `20260101000000` to `20261101000000`). The root-level `create-schema.sql` and `fix-phase*.sql` files are identical copies of the first 7 migrations kept for running in the Supabase SQL editor.

| Group | Tables | Plain-English purpose |
|---|---|---|
| **People & portal config** (2) | `profiles`, `portal_settings` | `profiles`: one row per login user (linked 1-to-1 to `auth.users.id`), stores `role` (`admin`/`trainer`/`trainee` enum), `full_name`, `email`, `is_active`, `avatar_url`, `avatar_template`. `portal_settings`: single row `id = 'default'` with `feedback_form_url`, `support_email`, and `certificate_template` JSONB. |
| **Courses & learning content** (5) | `courses`, `modules`, `module_attachments`, `enrollments`, `lessons` | `courses`: title, description, `trainer_id`, `category`, `thumbnail_url`, `status` (`draft`/`published`/`archived`), `completion_rule` (`modules`, `final`, `modules_and_final`). `modules`: title, Markdown `content`, `video_url`, `position`, `passing_score` (default 80), `duration_minutes`, `prerequisite_lock` (default true), `due_date` OR `due_days` after enrolment. `module_attachments`: downloadable files (`file_path`) OR external links (`external_url`), never both. `enrollments`: links `user_id` + `course_id` (unique pair, plus optional `cohort_id`). `lessons`: legacy table still in schema, **not used by the current UI**. |
| **Quizzes, answers & progress** (7) | `quizzes`, `questions`, `question_keys`, `quiz_attempts`, `quiz_answers`, `module_progress`, `module_video_progress` | `quizzes`: module or final quiz (`quiz_type`, `module_id` or course-level), `passing_score`, `time_limit_minutes`. `questions`: question `text`, `options` (JSONB array of 4 strings), `position`. **`question_keys`:** private `correct_index` per question — **RLS enabled with ZERO policies and all privileges revoked from `anon` and `authenticated`**, so browsers can never read answer keys directly. `quiz_attempts`: attempt with `started_at`, server deadline `expires_at`, `score`, `passed`, `correct_count`, `total_questions`, `completed_at` (partial unique index ensures only one unfinished attempt per user per quiz). `quiz_answers`: selected option per attempt/question (`is_correct` stays null until submit). `module_progress`: per learner/module `passed`, `best_score`, `attempts`. `module_video_progress`: watch seconds, percent, completed flag (90% threshold). |
| **Assignments & rubric grading** (4) | `assignments`, `rubric_criteria`, `assignment_submissions`, `assignment_grades` | `assignments`: course/module, title, description, instructions, `due_at`, `passing_score` (default 70%), `status` (`draft`/`published`/`closed`), `created_by`. `rubric_criteria`: named criteria with `max_points` and order. `assignment_submissions`: trainee `text_content` and/or `file_path` + `file_name`, `is_late` flag, unique per trainee per assignment. `assignment_grades`: total `score`/`max_points`/`percentage`, `passed`, `feedback`, `criterion_scores` JSONB, `released` boolean, `graded_by`. Direct writes to all 4 are revoked — writes go through RPCs. |
| **Cohorts (batches)** (2) | `cohorts`, `cohort_members` | `cohorts`: course batch with `title`, `description`, `start_date`, `end_date`, `trainer_id`. Status (upcoming/active/ended) is computed from dates in the UI (`src/lib/course.ts`) — there is **no `status` or `capacity` column**. `cohort_members`: which users belong to which cohort (unique pair). |
| **Certificates & SCORM** (2) | `certificates`, `scorm_packages` | `certificates`: unique `certificate_number` (format `CC-YYYYMMDD-XXXXXX`), `user_id`, `course_id`, optional `cohort_id`, `issued_at`, `template_version`, optional `pdf_url`; unique `(user_id, course_id)` so one cert per course per learner. `scorm_packages`: imported package metadata, manifest JSONB, storage path `package_url`, `organization`, `masteryscore`, `total_time`. |
| **Notifications & email queue** (3) | `notifications`, `notification_preferences`, `email_queue` | `notifications`: `user_id`, `type` (`quiz_due`, `module_due`, `cohort_start`, `certificate_issued`, `new_enrollment`, `grade_released`, `announcement`, `system`), `title`, `body`, `data` JSONB, `read_at`. Added to `supabase_realtime` publication. `notification_preferences`: per-user toggles (in-app/email enabled, per-type toggles, reminder lead hours). `email_queue`: table intended for future email sending — **nothing in the app sends emails from it** (see §5.8). |

**RLS pattern in simple terms:**
- Helper functions inside RLS policies avoid recursion and keep rules readable:
  - `is_active_user()` — user has an active profile.
  - `is_staff()` — active admin or trainer.
  - `is_admin()` — active admin.
  - `can_author_course(p_course_id)` — active admin OR the course's assigned trainer (`trainer_id = auth.uid()`).
- Examples:
  - Learners read a course/module/quiz only if it is **not `draft`** and they are active (staff see drafts too).
  - Trainees read **only their own** attempts, answers, submissions, grades (and grades only when `released = true`), certificates, and notifications; staff/course authors can read student records they teach.
  - Only course authors (`can_author_course`) can create/edit modules, quizzes, questions, attachments, cohorts, and SCORM packages for that course.
  - Storage paths also carry course/user IDs, and storage policies parse the path to enforce ownership.

**Practical note for setting up a brand-new database:**
Most RLS policies are in the 15 migrations, but `HANDOFF.md` records a few extra policies applied manually via the Supabase SQL editor (`fix-profiles-rls.sql` for staff-read-all-profiles, `fix-admin-rls.sql` for admin insert/delete on courses/modules/lessons/enrollments and admin profile updates, and related grants). If someone spins up a fresh Supabase project using only `supabase db push`, those few manual policies need to be re-applied for full admin/staff workflows.

### 5.3 RPC functions called by the frontend (25 distinct RPC names, 28 call sites)

These are **exact names** from `src` (verified by scanning every `.rpc(...)` call).

#### A. Quiz engine — `src/lib/quizApi.ts` (called by `QuizRunner.tsx` / module & final quiz pages)
| RPC name | What it does in simple terms |
|---|---|
| `start_quiz_attempt` | Checks the user is active and the module/final quiz is unlocked (enforces server-side `module_unlocked` / `final_unlocked` and cohort date window). Uses an advisory lock so double-clicks cannot create two attempts. Resumes an existing unfinished attempt (same `expires_at` deadline and previously saved answers) or creates a new attempt. Auto-submits an expired attempt. Returns questions, options, saved answers and server clock — **never correct answers**. |
| `save_quiz_answer` | Autosaves (or clears) one selected option for an attempt. Verifies attempt ownership and that `expires_at` has not passed. Leaves `is_correct` null until submission. |
| `submit_quiz_attempt` | Grades all answers **on the server** by comparing against private `question_keys`. Sets `score`, `passed`, `correct_count`, `completed_at`, and updates `quiz_answers.is_correct`. Upserts `module_progress` keeping `passed = true` once earned and the highest `best_score`. **Idempotent:** submitting an already-completed attempt just returns its result instead of re-grading. Returns the answer review (now with `correct_index`). |
| `get_attempt_review` | Returns the full question-by-question review (including correct answers) **only after** an attempt is completed, and only to the attempt owner or staff. |

#### B. Course & quiz authoring — `CourseEditor.tsx`, `CreateQuiz.tsx`, `AdminCourses.tsx`, `TrainerCourses.tsx`
| RPC name | What it does in simple terms |
|---|---|
| `create_quiz_with_questions` | Atomically creates a quiz row + all its questions + private `question_keys` in one transaction, after checking `can_author_course` (admin or assigned trainer). Validates quiz type (`module`/`final`), module ownership, and pass mark; syncs `modules.passing_score`. Called in `CreateQuiz.tsx`. |
| `reorder_modules` | Takes `p_course_id` and an ordered array of module IDs (`uuid[]`). Verifies the IDs exactly match that course's modules, then rewrites `position` numbers atomically so concurrent edits cannot scramble order. Called in `CourseEditor.tsx`. |
| `duplicate_course` | Deep-copies an existing course into a **new draft course**: modules, attachment references, module & final quizzes, questions and private answer keys. Does **not** copy learner enrollments, attempts or grades. Shared storage files are reference-counted in the UI so deleting a duplicate does not break the original. |

*(Also in DB: `admin_set_question_key(p_question_id, p_correct_index)` — not called from browser `src`, but used by `scripts/fix-quiz-answers.mjs` to set/sync the 50 answer keys.)*

#### C. Video progress — `src/lib/videoProgress.ts`
| RPC name | What it does in simple terms |
|---|---|
| `record_video_progress` | Records watch progress for unlocked modules. Clamps `watched_seconds` to valid bounds (e.g., `400` seconds watched of a `300`-second video clamps to 100%), keeps best monotonic progress, and marks `completed` at **≥ 90%** watched. Powers the "Watched" badge in `ModuleVideo.tsx` (YouTube IFrame API events + hosted `<video>` player). **Note:** video watching is informational — passing quizzes, not video watch time, gates module progression (strict watch-gating was removed in commit `9520923`). |

#### D. Assignments & rubric grading — `src/lib/assignmentApi.ts`
| RPC name | What it does in simple terms |
|---|---|
| `create_assignment` | Checks `can_author_course`, validates the rubric criteria JSON array, and inserts `assignments` + `rubric_criteria` rows atomically. |
| `update_assignment` | Author-only edit of assignment fields and replacement of rubric criteria. **Blocked if any submission has already been graded**, protecting grade integrity. |
| `set_assignment_status` | Author-only switch between `draft`, `published`, and `closed`. Learners only see `published` assignments for courses they are enrolled in. |
| `submit_assignment` | Checks user is active, enrolled, assignment is `published`, and not already graded. Requires non-empty text or a file, and validates file path format `courses/<courseId>/assignments/<assignmentId>/<userId>/<filename>` so nobody can attach someone else's file path. Sets `is_late` using the **server clock** (`now() > due_at`) and upserts the submission. |
| `grade_assignment_submission` | Trainer/author-only (`can_grade_assignment`). Validates exactly one score per rubric criterion, within `0..max_points`. Computes total score, max points, percentage, and `passed` (`percentage >= passing_score`). Saves criterion breakdown + feedback. On **first grade release**, calls `send_notification` of type `grade_released` (wrapped safely so grading never fails if notification fails). |

#### E. Certificates & SCORM — `src/lib/certificates.ts`, `CertificateManager.tsx`, `src/lib/scorm.ts`
| RPC name | What it does in simple terms |
|---|---|
| `issue_certificate` | Caller must be the learner themselves or staff. Checks course is `published`, learner meets unlock/completion conditions (`final_unlocked` / completion state per migration), and no certificate exists yet. Generates unique `CC-YYYYMMDD-<6 hex>` certificate number and inserts `certificates` row (`pdf_url` starts null — printable version is generated in the UI). |
| `verify_certificate` | **Public** (`EXECUTE` granted to `anon` and `authenticated`). Given a certificate number, returns only safe public fields: `certificate_number`, `issued_at`, `template_version`, `course_title`, `trainee_name`, `cohort_name`. Powers the no-login `/verify/:certificateCode` page. |
| `get_certificate_template` | Returns `certificate_template` JSON from `portal_settings` (or built-in defaults: organisation name, logo URL, signature name/title, footer text). Used on the printable certificate. |
| `set_certificate_template` | Admin-only (`is_admin()`) update of `certificate_template` JSON in `portal_settings`. Used by `CertificateManager.tsx`. |
| `import_scorm_package` | Author-only (`can_author_course`). Validates the parsed SCORM manifest has organizations/items, inserts a `scorm_packages` row, and **creates course modules** from manifest items (and module quizzes based on `masteryscore` where present), returning how many modules were created. |

#### F. Notifications — `src/lib/notifications.ts`
| RPC name | What it does in simple terms |
|---|---|
| `get_unread_notification_count` | Returns count of caller's unread notifications (`read_at IS NULL`). Used to render the red badge on the bell. |
| `mark_notifications_read` | Marks a given list of notification IDs as read, only for the caller's own rows. |
| `mark_all_notifications_read` | Marks all of the caller's unread notifications as read. |
| `send_notification` | Inserts one in-app notification after checking the recipient's `notification_preferences` (both `in_app_enabled` and the specific type toggle). Called by grading and other server flows. |
| `send_announcement` | Broadcasts an `announcement` notification to a list of user IDs or, if none given, to all active profiles (respecting per-user preferences via `send_notification`). Called from the Notifications page (`src/lib/notifications.ts`). |
| `get_notification_preferences` | Returns the caller's preferences row, automatically creating a default row if missing. |
| `update_notification_preferences` | Partially updates only the fields passed in (uses `COALESCE`), creating the row if needed. Used by `NotificationPreferences.tsx` shared across all three portals. |

### 5.4 Other database functions (helpers used inside RLS, not called directly from browser)
`is_active_user()`, `is_staff()`, `is_admin()`, `can_author_course(course_id)`, `can_author_course_path(path)`, `storage_course_id(path)`, `can_manage_course_storage_object(path)`, `module_unlocked(course_id, module_id)` (active user + course not draft + within cohort window + `prerequisite_lock` check + all earlier modules passed), `final_unlocked(course_id)` (respects `completion_rule`: if `'final'` opens immediately; otherwise requires modules passed + cohort window), `is_cohort_member`, `can_author_cohort_course`, `can_author_scorm_course`, `can_view_assignment` (author OR published+enrolled), `can_grade_assignment` (active course author).

Three reminder RPCs also exist in SQL (`send_quiz_due_reminders`, `send_module_due_reminders`, `send_cohort_start_reminders`), plus `delete_profile_avatar` — **none are called by the frontend**, and no `pg_cron` schedule is configured to run the reminders automatically.

### 5.5 Database triggers (exactly 3)

| Trigger name | Fires when | Trigger function & what it does |
|---|---|---|
| `on_auth_user_created` | After a new row is inserted into `auth.users` (any new signup/admin-created user) | `handle_new_user()`: automatically inserts a matching row into `public.profiles (id, email)` (defaults `role = 'trainee'`, `is_active = true`), or updates email on conflict. |
| `guard_profile_privileged_fields` | Before any `UPDATE` on `public.profiles` | `guard_profile_privileged_fields()`: if `role` or `is_active` changes, requires the actor to be an active admin. Also **blocks an admin from demoting or deactivating themselves** and **prevents removing the last active admin** ("At least one active administrator must remain"). Stops a trainee from promoting themselves to admin via a direct API call even though they can edit their own name/avatar. |
| `on_auth_user_created_notifications` | After a new row is inserted into `auth.users` | `handle_new_user_notifications()`: inserts a default `notification_preferences` row for the new user (`ON CONFLICT DO NOTHING`). |

There are **no `updated_at` auto-triggers** (RPCs set `updated_at` explicitly) and **no certificate auto-issue trigger** (certificates are issued via `issue_certificate` RPC).

### 5.6 Supabase Storage — buckets and signed URLs

8 buckets are created in SQL, but **only 5 are actively used by frontend code** (`src/lib/storage.ts` and `src/lib/certificates.ts`). Good to state accurately if asked:

| Bucket (actively used) | Public? | Size limit | What is stored & how accessed |
|---|---|---|---|
| `course-assets` | **Private** | 50 MB | Uploaded module videos, module attachments, and **SCORM `.zip` uploads** (yes — SCORM zips go here under `courses/<courseId>/scorm/...` via `uploadCourseFile`, not into the `scorm-packages` bucket). Read via **time-limited signed URLs** (`createSignedUrl`); policies allow staff or active learners on a non-draft course; write/delete only via `can_author_course_path`. |
| `course-thumbnails` | **Public** | 5 MB | Course cover images (`getPublicUrl`). Anyone can view image URLs; only course authors can upload/delete. |
| `submissions` | **Private** | 50 MB | Trainee assignment uploads at `courses/<courseId>/assignments/<assignmentId>/<userId>/<file>`. Storage policy enforces `userId` segment matches `auth.uid()` for writes; trainers/staff read via signed URLs (`signedSubmissionUrl`). |
| `profile-photos` | **Public** | 5 MB | Avatar images at `<userId>/<timestamp>-<name>` (JPEG/PNG/WebP/GIF). Only owner can upload/update/delete their folder (`auth.uid()::text = split_part(name, '/', 1)`). |
| `certificates` | **Private** | 10 MB | Optional uploaded certificate PDFs/images. Downloaded via **300-second (5-minute) signed URLs** in `TraineeCertificates.tsx` and `certificates.ts`. Read policy allows owner, staff, or the matching certificate record. |

*Buckets provisioned in SQL but not referenced by `supabase.storage.from(...)` in `src`:* `module-attachments`, `course-media` (module files actually use `course-assets`), and `scorm-packages` (SCORM zips also use `course-assets`).

### 5.7 Supabase Realtime

- SQL migration `20260802000000_phase2_notifications_realtime.sql` adds `public.notifications` to the `supabase_realtime` publication.
- Frontend helper `subscribeToNotifications` (`src/lib/notifications.ts`) opens `supabase.channel(name).on('postgres_changes', ...)` listening to **INSERT** and **UPDATE** events on `notifications`, with cleanup via `supabase.removeChannel`.
- Two live subscribers:
  - Desktop bell: `NotificationBell.tsx` (channel `'notifications-desktop-bell'`).
  - Mobile header bell: `MobileHeader.tsx` (channel `'notifications-mobile-header'`).
- Because RLS applies to Realtime, users only receive notification rows they are allowed to read. When a trainer releases an assignment grade (or an admin sends an announcement), the learner's bell badge updates **without refreshing the page**.
- No other tables use Realtime.

### 5.8 Supabase Edge Functions (Deno serverless functions)

Located in `supabase/functions/`. Written in TypeScript for Deno, using `esm.sh` Supabase JS and `Deno` std HTTP server.

1. **`create-user` — ACTIVE and used by the app.**
   - **Where called:** `src/pages/admin/AdminUsers.tsx` via standard `fetch(`${VITE_SUPABASE_URL}/functions/v1/create-user`, ...)` with header `Authorization: Bearer <admin access token>` — used both for **single user creation** and **bulk CSV user import** (loops calls per CSV row). *(Note: we use `fetch`, not `supabase.functions.invoke`.)*
   - **What it does:**
     1. Validates the caller's JWT with `admin.auth.getUser(token)` and checks `profiles.role === 'admin'`. Non-admins are rejected.
     2. Uses the secret **`SUPABASE_SERVICE_ROLE_KEY`** (stored only in Supabase Edge Function secrets, never in the browser) to call `admin.auth.admin.createUser` with `email_confirm: true` and metadata.
     3. Upserts `public.profiles` with the chosen `role` (`admin`, `trainer`, or `trainee`), `full_name`, `is_active` (cleans up the auth user if profile creation fails).
     4. **Auto-enrolment:** Looks up course by exact title `"Workplace Communication & Professional Etiquette"` and, for trainees, best-effort upserts an `enrollments` row (note: matching is by hardcoded title, so if renamed in the DB auto-enrolment silently skips).
     5. Returns generated login details (`email`, `password`, `user_id`) to the admin UI so the admin can hand them to the user. **It does not send welcome emails** (no Resend/SendGrid integration).
2. **`create-trainee` — present in repo, NOT called by current frontend.**
   - An older specialized version that hardcodes `role = "trainee"` and always enrols in the same course title. Kept in `supabase/functions/` but nothing in `src` invokes it.

### 5.9 What Supabase features are NOT used or NOT wired yet (be honest!)
- **Database views / materialized views:** None created (`0` `CREATE VIEW` statements). Queries use tables and RPCs.
- **Email delivery:** `email_queue` table exists, and `send_notification` has a comment stub about email, but **there is no email-sending Edge Function and no cron job**. In-app notifications and Realtime work fully; course feedback uses an external **Google Form**.
- **Scheduled reminder jobs:** Reminder SQL functions exist, but `pg_cron` is not scheduled.
- **Stripe / payments:** Not implemented (only CSP allow-list mentions Stripe domains).
- **AI chatbot / LLM feature:** Not implemented anywhere in `src`. (The early `course_content.md` brief mentioned grounding an AI helper in course material, but it was never built — if jury asks, say so honestly and point to real implemented features instead.)

---

## 6. What course content exists right now?

### 6.1 Crucial distinction: source content vs SQL seed vs live database
- **There are NO course seed rows in SQL migrations or seed scripts.** No migration runs `INSERT INTO courses ...` with literal titles/questions. All `INSERT` statements inside migrations are either inside parameterized RPC functions, inserting storage bucket definitions, or inserting the singleton `portal_settings` row.
- **The canonical course content lives in three places:**
  1. **`course_content.md` (repo root)** — the full supplied course manuscript and question bank (all 4 modules of reading material, 4 video URLs, and **all 50 multiple-choice questions with 4 options and correct answers**).
  2. **`scripts/fix-quiz-answers.mjs`** — a maintenance script holding the exact correct-answer text for all 50 questions, keyed by exact quiz title, which syncs them into private `question_keys` via `admin_set_question_key`.
  3. **The live Supabase database** — content entered through the database/UI (documented in `HANDOFF.md`, not SQL-seeded).
- **Verification boundary:** In this environment we have `.env.local` (Supabase URL + anon key) but **no test account passwords**, and unpublished course rows require login (`status <> 'draft' AND is_active_user()`). So below we clearly separate:
  - **Committed source content** (`course_content.md`, exact and verifiable in the repo), and
  - **Last documented live DB state** from `HANDOFF.md` (checked in December 2026 — live records can change as people use the app).

### 6.2 The course (the one supplied course in the project)

**Title:** **Workplace Communication & Professional Etiquette**
- **Fixed course ID in live DB (documented):** `57474486-6b80-4983-9efb-31fcde9c6c29`
- **Category:** Soft Skills · **Level:** Beginner · **Target audience:** All employees
- **Estimated duration:** Approximately **2 hours** (per `course_content.md`; module-level minute durations aren't specified in the document)
- **Assigned trainer:** Priya Nair (`priya.nair@capacityconnect.co.in`)
- **Structure:** **4 modules + 5 quizzes** (4 module quizzes + 1 final assessment) = **50 unique questions total**
- **How a module is delivered in the app:** `modules.content` (Markdown reading text) + `modules.video_url` (YouTube embed) + optional `module_attachments` + 1 linked module quiz. The trainer screens' "content items" count is `video (1) + reading content (1)` per module = **8 content items** across 4 modules (this is why older notes say "8 lessons"; they are 4 videos + 4 readings, not rows in the legacy `lessons` table). No PDF attachments are specified in `course_content.md` (though the app supports attaching them).

### 6.3 Module-by-module contents (exact from `course_content.md`)

| # | Module title | What the reading material teaches (exact subtopics) | Video material | Key takeaway |
|---|---|---|---|---|
| **1** | **Effective Workplace Communication** | 1.1 Forms of workplace communication (face-to-face, telephone/video, written, meetings & presentations) · 1.2 Verbal, non-verbal and written communication · 1.3 Active listening · 1.4 Clear and respectful communication · 1.5 Handling misunderstandings | "Communication Skills at Work: 4 Key Tips — Indeed Career Tips" · `https://www.youtube.com/watch?v=CIHkuLgeBcA` | *"Communicate clearly, listen carefully and treat others respectfully."* |
| **2** | **Email and Professional Messaging** | 2.1 Structure of a professional email (subject, greeting, body, closing, signature) · 2.2 Example email ("Submission of Monthly Attendance Report" signed by Arun, Administration Department) · 2.3 Professional workplace messaging (rewriting "Report done. Check it." politely) · 2.4 Choosing email vs instant messaging (or call/meeting) · 2.5 Common mistakes | "What You Need to Know About Email Etiquette in the Workplace — Indeed Career Tips" · `https://www.youtube.com/watch?v=3eLzpJcst5Y` | *"Every workplace message represents your professional attitude. Make messages clear, polite and appropriate."* |
| **3** | **Teamwork and Collaboration** | 3.1 Understanding teamwork · 3.2 Benefits of collaboration · 3.3 Individual responsibilities · 3.4 Handling disagreements · 3.5 Giving and receiving feedback · 3.6 Building trust | "How to Improve Team Communication and Collaboration — Jotform" · `https://www.youtube.com/watch?v=nU9tjsqrHyo` | *"Effective teamwork depends on cooperation, communication, trust and shared responsibility."* |
| **4** | **Workplace Etiquette** | 4.1 Professional behaviour · 4.2 Punctuality and time discipline · 4.3 Respecting colleagues and managers · 4.4 Meeting etiquette (before / during / after) · 4.5 Taking responsibility · 4.6 Organisational policies | "Professionalism in the Workplace" · `https://www.youtube.com/watch?v=y99QRXBpNcw` | *"Professionalism is demonstrated through respectful behaviour, punctuality, responsibility and consistent workplace conduct."* |

*(Each module in `course_content.md` has a note to verify video availability/embedding before publishing — good practice to open them once before the live demo.)*

### 6.4 Assessments / quizzes — exact rules and contents

**Rules for this course:**
- Each quiz has **10 multiple-choice questions**, **4 options (A–D)** each, **1 correct answer**, **1 mark per question**.
- **Pass mark: 8/10 (80%)** for every module quiz and the final assessment. (`modules.passing_score` defaults to 80 and `course_content.md` requires 80%. Note: the generic "Create Quiz" form defaults new quizzes to 70% / 30 minutes unless changed — the supplied 5 course quizzes are the 80% pass-mark set.)
- **Time limit:** `course_content.md` does not specify one (`quizzes.time_limit_minutes` is nullable). The quiz engine fully supports timed quizzes with server-enforced `expires_at` deadlines, and `CreateQuiz.tsx` defaults to 30 minutes when authoring new quizzes.
- **Attempts / retakes:** Unlimited retakes — there is no maximum attempt cap. Failed quizzes can be reviewed and retaken. Every attempt is recorded separately with its score and pass/fail flag, while `module_progress` remembers `best_score` and once-passed status. If a trainee reloads mid-quiz, the same unfinished attempt resumes with its original deadline and saved answers.
- **Progression (default `completion_rule = 'modules_and_final'`):** Must pass all 4 module quizzes to unlock the Final Assessment. Courses can alternatively be configured in Course Editor to `modules` (modules only) or `final` (final only). Correct answers are **hidden before submission** and revealed only on the post-submission review screen.

| Quiz title (exact) | Questions & what they test | Pass mark |
|---|---|---|
| **Module 1 Quiz: Effective Workplace Communication** | 10 MCQs: main purpose of communication (B — share information clearly & support teamwork), example of non-verbal communication (C — maintaining eye contact), active listening (B — paying attention/understanding), giving clear instructions (C — simple & specific language), written communication form (B — email), hearing an important task explanation (C — listen & ask questions), handling misunderstandings (B — stay calm & clarify), respectful behaviour (C — listening & respecting views), importance of tone of voice (A — influences how message is understood), confirming an instruction (B — repeat/summarise to check). | 80% (8/10) |
| **Module 2 Quiz: Email and Professional Messaging** | 10 MCQs: purpose of subject line (B), appropriate formal opening (C — "Dear Sir,"), email body content (A — main message clear & polite), mentioned attachment check (B — verify correct file attached), best use of instant messaging (A — brief update), most professional rewrite (C — "Good afternoon. I have completed the report and shared it for your review."), when email beats chat (A — formal message with attachment), common messaging mistake (C — sending to wrong person), avoiding confidential info in unauthorised chats (A — may expose sensitive company info), purpose of signature (B — identify sender & details). | 80% (8/10) |
| **Module 3 Quiz: Teamwork and Collaboration** | 10 MCQs: teamwork meaning (B — working together toward shared goal), successful team trait (C — shared objectives & cooperation), how collaboration improves performance (B — share knowledge & solve problems together), unable to finish task on time (C — inform relevant team member/supervisor), responsibility (A — complete work within deadline), handling disagreement (B — discuss calmly & consider solutions), purpose of constructive feedback (C — help someone improve), good response to feedback (A — listen & consider improving), building trust (B — keep commitments & communicate honestly), importance of understanding your role (B — responsibilities clear & coordination). | 80% (8/10) |
| **Module 4 Quiz: Workplace Etiquette** | 10 MCQs: what etiquette means (B — professional behaviour & standards at work), punctuality (B — joining meetings on time), expecting to miss a deadline (A — inform relevant person ASAP), respecting colleagues (C — listening when speaking), before a meeting (A — check time & prepare material), online meeting when not speaking (B — mute microphone), after making a mistake (C — acknowledge & take corrective action), example of organisational policy (B — company attendance policy), respecting boundaries (A — maintain respectful relationships), positive environment (C — treating others respectfully & cooperating). | 80% (8/10) |
| **Workplace Communication & Professional Etiquette — Final Assessment** | **10 brand-new scenario questions** (not repeated from module quizzes): coverage **M1 = 2, M2 = 2, M3 = 3, M4 = 3**. Correct answer sequence in order: **1-C, 2-B, 3-A, 4-B, 5-C, 6-B, 7-A, 8-B, 9-C, 10-C**. Scenarios include: unclear colleague instruction (C — politely ask & confirm), best combination of communication skills (B — clear messages, active listening, respectful responses), formal report to manager (A — formal email with clear subject & attachment), before sending a message (B — check recipient, wording, attachments), two team members disagreeing (C — discuss respectfully & agree practical solution), finishing early (B — offer help to colleagues), receiving useful feedback (A — listen & consider applying), arriving late to meeting (B — inform relevant person ASAP), someone presenting online (C — pay attention & avoid interruptions), sending wrong report by accident (C — acknowledge, inform & correct). | 80% (8/10) |

**Sample question you can read aloud to the jury (shows real content, not lorem ipsum):**
> *Final Assessment Q3:* "You need to send a formal report to your manager for review. Which communication method is most appropriate?"
> A. A formal email with a clear subject and the report attached ✅
> B. An unrelated social media post
> C. A message with no explanation or attachment
> D. An informal message sent to an unrelated group

All 50 full questions and options are in `course_content.md` (§4–5) if the jury asks for more examples.

### 6.5 Demo accounts, enrollments and learner data (last documented in `HANDOFF.md`)

Passwords are managed in Supabase Auth and **never committed to the repo** — get them from the project admin before demo day.

| Role | Name | Email | Documented live state (Dec 2026) |
|---|---|---|---|
| Admin | Abhishek B (Abhishek Bachan) | `abhishek.bachan@capacityconnect.co.in` | Portal administrator |
| Admin (extra) | Displayed as "Aron" (name derived from email; `full_name` empty) | (see admin team) | Extra admin account (`c361f7b0…`); project owner asked to keep it |
| Trainer | Priya Nair | `priya.nair@capacityconnect.co.in` | Assigned trainer of the 1 course |
| Trainee | Alex Raj | `alex.raj@capacityconnect.co.in` | Enrolled; active test learner (e.g., Module 1 attempts of **10% → 100% → 100%** show failing, retaking, and best-score preservation `best_score = 100`, `passed = true`) |
| Trainee | Nila Hegde | `nila.hegde@capacityconnect.co.in` | Enrolled; minimal/no attempts at last check |
| Trainee | Vaseegaran | `vaseegaran@capacityconnect.co.in` | Enrolled; 1 passed attempt at last check |

*(3 learner enrollments were documented for this course. Real-time attempt counts change whenever someone practices — quote live numbers from the screen during the presentation, not these historical notes.)*

### 6.6 What content is NOT pre-seeded (important for demo planning!)

- **Assignments:** **Zero assignment rows are seeded** in SQL/scripts, and none are specified in `course_content.md`. The full assignments + rubric + submission + grading engine is built and live in code, but you should **log in as trainer/admin before demo day and check whether any assignments exist in the live database**. If none exist, create 1–2 demo assignments (e.g., "Workplace Communication Case Study" with 3–4 rubric criteria and a pass mark of 70%) and submit one as Alex so you can show grading live.
- **Cohorts (batches):** **Zero cohort rows are seeded** in SQL. Cohorts are created manually in **Course Editor → Cohorts** tab (`CohortManager.tsx`). Check live DB before claiming a cohort count.
- **Certificates:** Not seeded by SQL. Issued via `issue_certificate` RPC (Course Editor → Certificates tab by admin, or trainee flow). Before demoing `/verify/...`, make sure at least one learner has a real certificate record and keep its `CC-...` code handy.
- **Extra courses:** The system **supports many courses** (create, duplicate, assign different trainers, SCORM import), and the demo database was scoped to the one course above. Nothing stops you from adding a second course — it just was not part of the supplied course pack.

---

## 7. End-to-end stories you can tell the jury (how features connect across the stack)

### Story 1 — Admin onboards a new trainee (Auth + Edge Function + Trigger + Auto-enrolment)
1. Admin opens `/admin/users` and enters name, email, password and role (or uploads a CSV of users).
2. Frontend calls the **`create-user` Edge Function** with the admin's access token (`fetch` to `/functions/v1/create-user`).
3. Edge Function verifies the caller really is an admin using `auth.getUser(token)`, then uses its server-only **service role key** to create the login in **Supabase Auth** (`email_confirm: true` so they can sign in immediately).
4. Two **database triggers** fire on the new `auth.users` row:
   - `handle_new_user` creates their `public.profiles` row; the Edge Function upserts it with the real `role` and `full_name`.
   - `handle_new_user_notifications` creates their default `notification_preferences`.
5. The Edge Function looks up `"Workplace Communication & Professional Etiquette"` and enrols the trainee in `enrollments`.
6. Admin UI shows the generated credentials to share with the trainee. When the trainee signs in, `RequireRole` checks their `profiles.role` and places them in `/trainee`.

### Story 2 — Authoring a course and learning a module (RLS + Markdown sanitization + Storage signed URLs)
1. Admin creates a course (status `draft`), assigns Priya (`trainer_id`) as trainer. (Or a trainer opens a course assigned to them.)
2. In the shared **`CourseEditor.tsx`**, they edit title, category, cover thumbnail (public `course-thumbnails` bucket), completion rule, and modules: reorder (`reorder_modules` RPC), set pass mark (synced to module quiz), duration, fixed `due_date` or relative `due_days` after enrolment, and `prerequisite_lock` toggle.
3. Lesson reading is written in **Markdown** with live preview — sanitized by **DOMPurify** before rendering to prevent script injection. Videos can be uploaded MP4/WebM to private `course-assets` (served via signed URLs) or added as validated YouTube/Vimeo/Loom/direct links. Handouts go into `module_attachments` (uploaded file or external URL).
4. Publishing sets `status = 'published'`, which makes it visible to enrolled active learners via RLS (`status <> 'draft' AND is_active_user()`). Non-assigned trainers see it read-only if staff view it, and trainees cannot edit it because `can_author_course` blocks them.
5. Trainee opens `/trainee/courses/:courseId/modules/:moduleId` (`ModuleView.tsx`): watches video (YouTube/hosted player records watch progress via `record_video_progress` for the 90% watched badge), reads sanitized notes, downloads attachments, checks resolved due date, and moves Previous/Next — Next stays locked if earlier prerequisite modules are not yet passed.

### Story 3 — Taking a quiz securely (the strongest security story for the jury)
1. Trainee clicks Start → frontend calls **`start_quiz_attempt` RPC**. Database checks module/final unlock rules and creates or resumes an attempt with server-computed `expires_at`. Returns questions & options **without correct answers**.
2. Every click saves via **`save_quiz_answer`** (autosave). If trainee refreshes or loses Wi-Fi briefly, they resume the **same attempt** with remaining time and saved choices intact.
3. Trainee clicks Submit (or time runs out — the server enforces `expires_at`, not just a browser countdown). Frontend calls **`submit_quiz_attempt`**.
4. Postgres grades answers by reading **`question_keys`** — a table with **zero browser grants**. It writes `score`, `passed`, `is_correct`, updates `module_progress` (`best_score`, `passed`), and returns the review.
5. Only now can the trainee see correct answers via **`get_attempt_review`** / the submit response. If they scored 70% (< 80%), they review, study the material, and retake a fresh attempt. Alex's documented Module 1 history (**10% → 100% → 100%**) is a real example of this retake loop working while keeping `best_score = 100`.
6. Passing modules unlocks later modules (when prerequisite lock is on) and the **Final Assessment** (under `modules_and_final` rule). On the results page (`CourseResults.tsx`), the trainee also sees the **Google Forms feedback link** (loaded from `portal_settings.feedback_form_url`).

### Story 4 — Assignment with rubric grading + Realtime notification (end-to-end cross-feature flow)
1. Trainer creates an assignment on their course via **`create_assignment`** with title, instructions, `due_at`, pass %, and rubric criteria (each with `max_points`).
2. Enrolled trainee opens it (`TraineeAssignmentDetail.tsx`), writes a response or uploads a PDF/DOCX file to the private **`submissions`** bucket, and submits via **`submit_assignment`**. Server checks path ownership and stamps `is_late` if past `due_at`.
3. Trainer opens `/trainer/submissions/:submissionId`, views text and downloads the file via a **signed URL**, enters points per criterion and feedback, and clicks Release/Grade → **`grade_assignment_submission`**.
4. Database validates scores don't exceed `max_points`, computes percentage and `passed` against `passing_score`, saves the grade, and (on first release) inserts a **`grade_released`** notification.
5. **Supabase Realtime** pushes that `INSERT` over WebSocket to the trainee's open browser — the bell in the header updates its unread count live. Trainee only sees the grade once `released = true` (enforced by RLS on `assignment_grades`), and once any grade exists the assignment's rubric cannot be silently rewritten (`update_assignment` blocks it).

### Story 5 — Certificate issuance and public QR verification
1. Learner meets the course completion requirements. A certificate record is created through **`issue_certificate`** (also callable from Course Editor → Certificates by an admin), which generates a unique number like `CC-20261215-1A2B3C`.
2. Learner opens `/trainee/certificates`:
   - Sees **Verify**, **Copy link**, and either **Download PDF** (if a PDF file URL exists, opened with a 5-minute signed URL) or **View / Print Certificate**.
   - **View / Print Certificate** opens `CertificatePrintModal` with the certificate template (from `get_certificate_template`), trainee name, course title, issue date, certificate number, and a **QR code (`qrcode.react`)** pointing to `https://<domain>/verify/<certificate_number>`. Clicking Print/Download triggers `window.print()` with clean print-only CSS so the user can save as PDF or print on paper.
3. Anyone — an employer, verifier, or jury member — scans the QR code or visits `/verify/:certificateCode` **without logging in**.
4. `VerifyCertificatePage.tsx` calls the public **`verify_certificate` RPC**, which returns only safe verification fields (certificate number, issue date, course title, trainee name, cohort name if any) — no private learner records are exposed.

### Story 6 — Cohorts, reports, SCORM import, and profile customization
- **Cohorts:** Admin/author groups learners into dated batches in Course Editor → Cohorts (`cohorts` + `cohort_members`, `cohort_id` also links on `enrollments`). Cohort date windows feed into `module_unlocked` / `final_unlocked` so modules/final quizzes respect batch timing.
- **Advanced reports:** `/admin/reports` (`AdminReportsV2.tsx`) aggregates live courses, attempts, users and cohorts into 6 tabs (overview, courses, trainers, trainees, quizzes, cohorts) with date-range presets (last 7/30/90 days, this/last month, this year), custom SVG `TrendChart` graphs, and **CSV export**.
- **SCORM import:** Admin opens Course Editor → SCORM Import (`ScormImporter.tsx`), uploads a `.zip`, **JSZip** unzips `imsmanifest.xml` in the browser, **DOMParser** reads it into JSON, zip uploads to `course-assets` under `scorm/`, and **`import_scorm_package`** creates course modules (and mastery-score quizzes) from the manifest. *(Be precise: this imports SCORM course structure into native modules — it is an importer, not a full SCORM runtime player.)*
- **Profile photo editor:** On any Profile page, `AvatarEditor.tsx` uses `<canvas>` to crop/zoom photos and apply frame templates, exports a 400×400 PNG, uploads to `profile-photos/<userId>/...`, and saves `avatar_url` + `avatar_template` on `profiles`.

---

## 8. Security summary (jury members love concrete security proof)

1. **Never trust the browser:**
   - `question_keys` table has **no RLS policies and no table grants** for `anon` or `authenticated`. Correct answers literally cannot be fetched by inspecting network traffic or calling the REST API before submission.
   - Direct writes to `quiz_attempts`, `quiz_answers`, `module_progress`, `module_video_progress`, `assignments`, `rubric_criteria`, `assignment_submissions`, and `assignment_grades` are revoked from normal users — all writes flow through vetted RPC functions.
2. **Role escalation is blocked at the database, not just hidden in UI:**
   - `guard_profile_privileged_fields` trigger stops a trainee from changing their own `role` to `admin` even though RLS allows them to edit their own profile row. It also prevents last-admin lockout and admin self-deactivation.
3. **Server-authoritative time and scoring:**
   - Quiz deadlines (`expires_at`) and lateness (`is_late` via `now() > due_at`) come from Postgres, not the user's laptop clock.
   - Video progress values are clamped and seek-to-end cannot fake full watch time.
4. **Defense-in-depth on files and pages:**
   - Private buckets with path-scoped policies and expiring signed URLs; only thumbnails and profile photos are public.
   - XSS prevention with DOMPurify on all Markdown rendering.
   - Full set of OWASP-style HTTP security headers in `vercel.json` (CSP, HSTS, X-Frame-Options DENY, nosniff, Permissions-Policy, etc.).
5. **Account & session hygiene:**
   - Deactivated accounts (`is_active = false`) are signed out locally and blocked by RLS helper functions (`is_active_user()`).
   - Sign-out clears service-worker caches and cached app data so shared-computer users do not see previous data.
   - Service role key stays strictly in Edge Function secrets.

---

## 9. Honest limitations — never overclaim these to the jury

If a judge asks directly, answer calmly with what works today and what the next step would be:

| Topic | Truthful status |
|---|---|
| **Email notifications** | In-app notifications + Realtime + per-user preferences are fully working. Outbound **email is not wired up** (`email_queue` is never processed; no Resend/SMTP Edge Function; reminder functions have no `pg_cron` schedule). Feedback link opens a Google Form. |
| **AI features** | **Not built.** Mentioned as a guideline in the original `course_content.md` brief, but there is no LLM/chatbot code in `src`. Do not claim an AI tutor exists. |
| **SCORM support** | **Import and structure mapping only.** Parses `imsmanifest.xml` to create native modules/quizzes and stores the zip. There is **no SCORM runtime player** in the trainee portal (trainees do not launch SCORM SCO iframes, and there is no SCORM runtime API `LMSInitialize`/`cmi` tracking). |
| **Video watch gating** | Watch percentage is tracked and shown as a **90% "Watched" badge**, but watching video does **not** gate taking the quiz. Passing prior quizzes is what unlocks modules. |
| **Certificate PDFs** | `issue_certificate` creates the certificate record and unique number; `pdf_url` starts empty. Trainees get a polished **print / Save-as-PDF** certificate with QR code (`window.print()`), and a **Download PDF** button appears if a PDF has been uploaded/stored to `certificates`. |
| **Seed data & fresh setup** | Course content is **not** in SQL seed files — a fresh empty Supabase database starts with zero courses until entered via UI or script. Also, a few RLS policies (staff-read-all profiles, admin course delete/insert grants) were applied manually in SQL editor per `HANDOFF.md`, so a fresh setup needs those reapplied. `create-user` auto-enrolment matches course by exact hardcoded title. |
| **Automated tests** | No unit-test framework (Jest/Vitest/Playwright) in `package.json`. Quality gates are TypeScript type-checking, Oxlint, production build, SQL/Node verification scripts (`scripts/verify-phase2.mjs` etc.), and browser verification. |
| **Unused legacy bits** | `lessons` table is in the schema but unused by UI; `create-trainee` Edge Function exists but is not called by frontend; `module-attachments`, `course-media`, `scorm-packages` buckets are provisioned in SQL but frontend uploads go to `course-assets` / `course-thumbnails` / `submissions` / `profile-photos`; `delete_profile_avatar` RPC exists but UI deletes via Storage API directly. |

---

## 10. Likely jury questions & simple model answers

1. **Q: Why did you choose Supabase instead of building a custom Node/Express backend?**
   - **A:** "For an LMS, most backend work is authentication, relational data, permissions, file storage and live notifications. Supabase gives us managed PostgreSQL, Auth, Storage and Realtime out of the box, while still letting us write serious backend logic in PostgreSQL functions (RPCs) and Edge Functions. Instead of writing CRUD endpoints in Express, we put our business rules directly next to the data in SQL with RLS and security-definer functions. It also means our security rules are enforced even if someone bypasses our UI."

2. **Q: How do you stop trainees from cheating on quizzes or seeing answers in DevTools?**
   - **A:** "Correct answers live in a separate table called `question_keys` with Row Level Security enabled, zero policies, and all SELECT grants revoked from logged-in users and anonymous users. The browser only ever receives question text and options from `start_quiz_attempt`. Grading happens inside `submit_quiz_attempt` on Postgres, and the timer deadline `expires_at` is also checked on the server. Even if someone inspects network calls or edits React state, they cannot read the answer keys or change their score."

3. **Q: What happens if a trainee refreshes the page in the middle of a timed quiz?**
   - **A:** "`start_quiz_attempt` checks for an unfinished attempt for that user and quiz. If one exists and hasn't expired, it returns that same attempt with its original `expires_at` deadline and all answers already saved via `save_quiz_answer`. And there's a partial unique index in Postgres on `(user_id, quiz_id)` where `completed_at IS NULL` so two open attempts cannot exist at once."

4. **Q: Can a trainee change their role to Admin by calling the Supabase API directly?**
   - **A:** "No. We specifically designed for that attack. RLS allows users to update their own `profiles` row so they can edit their name and avatar, but a `BEFORE UPDATE` trigger `guard_profile_privileged_fields` checks whether `role` or `is_active` is changing. If so, the caller must be an active admin. It also prevents an admin from deactivating themselves or deleting the last active admin."

5. **Q: How do you handle three different portals — three separate apps?**
   - **A:** "No, it's one React single-page application with three role-scoped route trees under `/admin`, `/trainer`, `/trainee`. Each route tree is wrapped in a `RequireRole` guard and a shared `AppShell` layout whose navigation comes from one config file (`src/lib/navigation.ts`). Underneath, every portal talks to the same Supabase database, and real isolation is enforced by RLS policies based on `profiles.role` and course ownership (`can_author_course`). A wrong-role user visiting another portal's URL is redirected to their own portal."

6. **Q: Can I be logged in as Admin and Trainee at the same time in two tabs?**
   - **A:** "Yes — we customized the Supabase client storage to use `sessionStorage` with a unique per-tab ID in the storage key. Normally Supabase uses `localStorage`, which would log out one tab when another signs in. With per-tab keys, we can demonstrate Admin, Trainer and Trainee side by side in separate tabs during this presentation."

7. **Q: How are files protected? Aren't Supabase URLs public?**
   - **A:** "Only two buckets are public: course thumbnails and profile photos, which are non-sensitive images. Course videos, attachments, assignment submissions and certificate PDFs are in **private buckets**. To view or download them, the app requests a **signed URL** from Supabase Storage that expires after a short time. Who is allowed to get that URL is controlled by storage RLS policies — for submissions, the file path contains the trainee's user ID and the policy checks it against `auth.uid()`."

8. **Q: Where does Markdown fit in? Is it safe?**
   - **A:** "Course reading content is authored in Markdown in our `CourseEditor` so non-technical trainers can write headings, bold text and bullet lists easily. `marked` converts it to HTML, and **DOMPurify** sanitizes that HTML before React renders it, stripping scripts and dangerous attributes. That prevents stored XSS — for example, a malicious script pasted into a lesson cannot execute in a learner's browser."

9. **Q: What is a cohort? How is it different from an enrollment?**
   - **A:** "An enrollment says a learner belongs to a course. A cohort is a dated batch or group of learners taking that course together — it has a title, start date, end date and trainer, plus a member list. Enrollments can link to a `cohort_id`, cohort membership controls visibility of cohort data, and cohort start/end dates feed into module and final quiz unlocking (`module_unlocked` / `final_unlocked`). Status like Upcoming, Active or Ended is derived from the dates."

10. **Q: How do certificates work? How does an outside employer trust one?**
    - **A:** "When completion rules are met, `issue_certificate` creates a database record with a unique human-readable code like `CC-20261215-XXXXXX` and prevents duplicate certificates for the same user and course. The learner can print a styled certificate or save it as PDF, and it carries a QR code pointing to `/verify/<code>`. That verification page is public — no login required — and calls a special RPC `verify_certificate` that returns only six safe fields like course title, trainee name, issue date and certificate number, never private profile or attempt data."

11. **Q: Is the app mobile friendly? Can it be used offline?**
    - **A:** "Yes on mobile — it has dedicated mobile layouts with a bottom tab bar, stacked cards instead of wide tables, and mobile header actions. It's also an installable PWA: our service worker caches the app shell and static assets so the interface loads offline, and page loads are network-first so users get fresh data whenever they're online. Live quiz attempts and submissions themselves need connectivity because they are server-graded and server-verified."

12. **Q: How are passwords and secrets stored?**
    - **A:** "Passwords are handled entirely by Supabase Auth — our database never stores raw passwords, and passwords are never committed to GitHub. The frontend only uses the public Supabase anon key plus Postgres RLS. The powerful `service_role` secret key is stored only inside Supabase Edge Function secrets on the server, used by `create-user` after verifying the caller is an admin."

13. **Q: How do you deploy and make sure broken code doesn't go live?**
    - **A:** "We use GitHub Actions CI/CD. Every push or pull request to `main` runs TypeScript type-checking (`tsc --noEmit`) and Oxlint, then runs `npm run build` (`tsc -b && vite build`). Pull requests deploy a Vercel preview URL; merges to `main` deploy production. Database changes are versioned as 15 ordered SQL migration files in `supabase/migrations/`."

14. **Q: Why does `course_content.md` say trainers don't create quizzes while your app lets them?**
    - **A:** "`course_content.md` was the original phase-one prototype specification, which fixed one course and centrally supplied questions. As the product evolved through later phases, we built a shared Course Editor and quiz builder so admins — and trainers for courses assigned to them — can author modules, quizzes and assignments. Both admin and assigned trainer write access is enforced in Postgres through `can_author_course`."

15. **Q: What would you build next if given more time?**
    - **A:** "Three clear next steps: first, connect real outbound email delivery and scheduled reminders by processing `email_queue` with an email provider (like Resend) from an Edge Function plus a scheduled cron trigger. Second, add an automated test suite (unit tests plus end-to-end Playwright tests) to complement our Node verification scripts. Third, move the remaining manually applied RLS policies into versioned migrations and make course auto-enrolment configurable rather than matched by a hardcoded course title."

---

## 11. Suggested live demo flow (10–12 minutes) & pre-demo checklist

### Before you present (do this 30 minutes early)
- [ ] Get working passwords from the team admin for one account per role (Alex Raj = trainee, Priya Nair = trainer, Abhishek = admin).
- [ ] Open **3 separate tabs** (or normal + incognito) and log in as Admin in one, Trainer in another, Trainee in the third — per-tab sessions mean they won't kick each other out.
- [ ] Check live data in Trainee → Courses that the course `"Workplace Communication & Professional Etiquette"` is `published` and enrolled.
- [ ] Check Trainer → Assignments and Submissions. If there are no assignments yet, create one published assignment and submit it as Alex so you can grade it live.
- [ ] Check Trainee → Certificates (or Course Editor → Certificates) and note a real `CC-...` certificate number. Open its `/verify/<code>` URL in an incognito window to prove it works without login.
- [ ] Check that the 4 YouTube videos load/embed properly (avoid heavy autoplay on venue Wi-Fi).
- [ ] Close dev-only routes like `/design` and don't open `HANDOFF.md` or SQL files unless a judge specifically asks for code/schema.

### Recommended demo run-of-show
1. **(1 min) Opening pitch:** Use the 60-second explanation from §1. State the 3 roles and Supabase-backed architecture.
2. **(2 min) Trainee experience (Tab 1):** Dashboard → open Module 1 → show video, Markdown reading, attachments/due date, watched badge → open module quiz → show timer, answer a couple questions, refresh page to **prove resume works**, then submit an attempt (or open an existing result) → show score, pass/fail, post-submission answer review, and retake option. Mention server grading and hidden `question_keys`.
3. **(2 min) Trainer experience (Tab 2):** Open Course Editor on their assigned course → show modules, Markdown editor with preview, reorder/lock/pass-mark settings → open Assignments & Submissions → grade Alex's submission by entering rubric scores and feedback and releasing it.
4. **(2 min) Live notification + learner result (back to Tab 1):** Show the notification bell updating **in real time** (or refresh inbox) with the grade notification → open Trainee → Assignments to see the released criterion-by-criterion score and feedback. Mention `grade_assignment_submission` RPC and Realtime `postgres_changes`.
5. **(2 min) Admin & analytics (Tab 3):** Show Users (roles, active toggle, mention `create-user` Edge Function for CSV bulk onboarding) → Reports (switch tabs, change date range, show SVG trend charts, export CSV) → Settings (portal feedback URL stored in `portal_settings`).
6. **(1.5 min) Certificates & public verification:** Show Trainee → Certificates (print preview with QR code) → open the `/verify/<code>` page in incognito → explain public `verify_certificate` RPC and safe field exposure.
7. **(1 min) Architecture & security close:** Briefly show the whiteboard diagram (§3) or summarize: React + TypeScript + Tailwind PWA on Vercel, Supabase Auth/Postgres/Storage/Realtime/Edge Functions, RLS on all 25 tables, private answer keys, `guard_profile_privileged_fields` trigger, GitHub Actions CI/CD. Then open for questions.

---

## Appendix: Quick file map (where to look in the codebase)

| Area | Path |
|---|---|
| App entry, service worker registration | `src/main.tsx`, `index.html` |
| Route table, portal route generation, `pageOverrides` | `src/App.tsx` |
| Role nav & mobile tab config | `src/lib/navigation.ts` |
| Supabase client (per-tab `sessionStorage` key) | `src/lib/supabase.ts` |
| Sign in/out, Microsoft OAuth, password reset | `src/lib/auth.ts`, `src/lib/authContext.tsx` |
| Role route guard | `src/components/auth/RequireRole.tsx` |
| Layout (sidebar, header, mobile tab bar, search, bell) | `src/components/layout/` |
| Course helpers (completion rule, due dates, lock logic, cohort status) | `src/lib/course.ts`, `src/lib/moduleAccess.ts` |
| Quiz typed RPC wrappers | `src/lib/quizApi.ts`, `src/components/trainee/QuizRunner.tsx` |
| Assignment API wrappers | `src/lib/assignmentApi.ts` |
| Notifications & Realtime helper | `src/lib/notifications.ts` |
| Certificates & templates & verification | `src/lib/certificates.ts`, `src/components/certificates/CertificatePrintModal.tsx`, `src/pages/public/VerifyCertificatePage.tsx` |
| Cohorts helpers & manager | `src/lib/cohorts.ts`, `src/components/admin/CohortManager.tsx` |
| SCORM upload/parse/import | `src/lib/scorm.ts`, `src/components/admin/ScormImporter.tsx` |
| Storage buckets, uploads, signed URLs, video link validation | `src/lib/storage.ts` |
| Markdown sanitization | `src/lib/markdown.ts`, `src/components/authoring/MarkdownEditor.tsx` |
| Shared course authoring studio (admin + trainer) | `src/pages/shared/CourseEditor.tsx` |
| Admin reports & charts | `src/pages/admin/AdminReportsV2.tsx`, `src/components/analytics/` |
| Avatar editor (canvas crop/zoom/frames) | `src/components/profile/AvatarEditor.tsx` |
| PWA manifest & service worker | `public/manifest.json`, `public/sw.js` |
| Design tokens & styles & print CSS | `src/index.css`, `docs/design-tokens.md` |
| SQL migrations (15 ordered files) | `supabase/migrations/` |
| Edge Functions | `supabase/functions/create-user/index.ts` (active), `supabase/functions/create-trainee/index.ts` (unused) |
| Supplied course text + all 50 questions | `course_content.md`, `scripts/fix-quiz-answers.mjs` |
| Build/lint config | `package.json`, `vite.config.ts`, `.oxlintrc.json` |
| Deployment headers & rewrites | `vercel.json` |
| CI/CD pipeline | `.github/workflows/ci.yml` |
| Agent handoff / historical live DB notes | `HANDOFF.md` (phase logs up to Phase 4 are historical; cross-check with code) |
