# CAPACITY CONNECT — Handoff / Resume Brief

Written for the next coding AI agent taking over this project.
Read this file first, then `docs/design-tokens.md`, then start.

---

## 1. What this project is

CAPACITY CONNECT is a 3-role learning management system (LMS) for "Capacity Connect"
workplace training. Three portals share one design system and one Supabase database.

| Portal | Route prefix | Demo account |
| --- | --- | --- |
| Trainee (learner) | `/trainee` | `alex.raj@capacityconnect.co.in` |
| Trainer (teacher) | `/trainer` | `priya.nair@capacityconnect.co.in` |
| Admin | `/admin` | `abhishek.bachan@capacityconnect.co.in` |

Passwords are managed in Supabase Auth and are never committed to this repository.
Ask the administrator for access.

Other trainee accounts:

| Name | Email |
| --- | --- |
| Nila Hegde | `nila.hegde@capacityconnect.co.in` |
| Vaseegaran | `vaseegaran@capacityconnect.co.in` |

Both additional trainee accounts were recreated in Supabase Auth on 13 Dec 2026.
Sign-in, profile names ("Nila Hegde", "Vaseegaran"), course enrollment and all Phase 2
checks were verified for both; their current user ids are
`78b4f44a-0e74-47e0-a147-dbc2715137ff` (Nila) and
`c953fa42-79a3-4cd0-9750-c8885f723641` (Vaseegaran).

## 2. Stack and layout

- React + TypeScript + Vite (v8), React Router v7 style routes
- Tailwind CSS v4 with a custom token layer (see `src/index.css`)
- Supabase (Postgres + Auth + RLS) via `@supabase/supabase-js`
- No test framework. Verification = `npm run lint` + `npm run build` + manual browser check.

Key paths:

```
src/
  App.tsx                    route table + pageOverrides map
  lib/navigation.ts          role nav definitions (drives sidebar + mobile tab bar)
  lib/supabase.ts            client
  lib/auth.ts                sign in/out helpers
  components/ui/             Avatar, Badge, Button, Card, CourseCard, Icon, Input, ProgressBar, StatCard
  components/dashboard/      DashboardHeading, DashboardSectionHead, PanelHeading, TextLink, IconChip, MobileKpi
  components/layout/         AppShell, AppHeader, Sidebar, MobileHeader, MobileTabBar  (DO NOT EDIT)
  components/auth/           SignOutButton
  pages/admin/               AdminDashboard + AdminUsers/Courses/Reports/Settings
  pages/trainer/             TrainerDashboard + TrainerCourses/Assessments/Trainees/Profile + CreateQuiz, QuizResults
  pages/shared/CourseEditor.tsx
                             shared course/module/roster authoring studio used by admin and trainer
  pages/trainee/             TraineeDashboard, CourseMaterials (legacy), ModuleView, ModuleQuiz,
                             FinalQuiz, CourseResults
  components/authoring/      MarkdownEditor, ModuleAttachments, CourseThumbnailField
  components/trainee/        QuizRunner, ModuleVideo
  lib/quizApi.ts             typed RPC contract for the server-graded quiz flow
  lib/videoProgress.ts       DB-backed watch progress helpers
  lib/course.ts              course status/completion, due dates, lock helper, counts, formatting
  lib/storage.ts             course upload validation, public/signed URLs, file removal
  lib/moduleAccess.ts        prerequisite-aware module/final lock checks
create-schema.sql            canonical schema (run once in Supabase SQL editor)
fix-phase1-hardening.sql     auth/RLS/content/portal-settings hardening (already applied)
fix-phase2-quizzes.sql       server-side quizzes + video tracking (Phase 2 migration, applied)
fix-phase3-authoring.sql     trainer course/module authoring policies + reorder_modules RPC (Phase 3, applied)
fix-phase4-authoring.sql     course/module authoring studio, attachments, storage buckets, duplicate RPC (Phase 4)
fix-rls.sql                  full RLS reset (already applied)
fix-profiles-rls.sql         staff-read-all-profiles policy (already applied)
fix-admin-rls.sql            admin write policies (already applied)
docs/design-tokens.md        design tokens extracted from Figma
scripts/verify-phase2.mjs    terminal verification for the Phase 2 migration
scripts/verify-phase3.mjs    terminal verification for the Phase 3 authoring policies
```

## 3. Running it

```powershell
npm install
npm run dev -- --host 127.0.0.1     # http://127.0.0.1:5173
npm run lint                        # oxlint
npm run build                       # tsc -b && vite build
```

Supabase project URL: `https://kaywkjsrxfuyuwuijrdz.supabase.co`
`.env.local` holds `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_FEEDBACK_FORM_URL`
(Google Form: `https://forms.gle/vwhHLds9CNvapKnHA`).

## 4. Build state right now

### Done and verified (loads real Supabase data, no console errors)

**Trainee**
- `/trainee` dashboard (live data, completion-rule aware)
- `/trainee/courses` — TraineeCourses.tsx (enrolled courses, status/category/thumbnail,
  module/content/quiz counts, prerequisite-aware continue link)
- `/trainee/results` — TraineeResults.tsx (own attempts, score, passed/retake, links to course results)
- `/trainee/progress` — TraineeProgress.tsx (progress derived from passed modules per course)
- `/trainee/profile` — TraineeProfile.tsx (name save, account details, sign out)
- `/trainee/courses/:courseId/materials` — legacy URL, redirects to `/trainee/courses`
- `/trainee/courses/:courseId/modules/:moduleId` — module video, sanitized Markdown reading,
  downloadable materials, relative/fixed due date, Previous/Next stepper with lock state
  (YouTube watch tracking, hosted file player, Vimeo/Loom embeds)
- `/trainee/courses/:courseId/modules/:moduleId/quiz` — module quiz (server-graded,
  resumeable timer, answers saved through RPCs)
- `/trainee/courses/:courseId/final-quiz` — final assessment (respects the course
  completion rule)
- `/trainee/courses/:courseId/results` — score, pass/fail, answer review (via
  `get_attempt_review`), Google Forms feedback CTA

**Trainer**
- `/trainer` dashboard (live data)
- `/trainer/courses` — TrainerCourses.tsx (own courses only, thumbnails/status/category/
  duration, dynamic counts, duplicate)
- `/trainer/courses/:courseId` — CourseEditor.tsx (read-only unless the course is assigned
  to the signed-in trainer; then metadata, modules, quizzes, materials and roster)
- `/trainer/assessments` — TrainerAssessments.tsx
- `/trainer/trainees` — TrainerTrainees.tsx
- `/trainer/profile` — TrainerProfile.tsx (name save tested and confirmed in DB)
- `/trainer/assessments/create` — CreateQuiz.tsx (course list limited to the trainer's own courses)
- `/trainer/assessments/:quizId/results` — QuizResults.tsx

**Admin**
- `/admin` dashboard (live data)
- `/admin/users` — AdminUsers.tsx (search, role filter, role dropdown, stats)
- `/admin/courses` — AdminCourses.tsx (stats, catalogue with status/thumbnail, New course, duplicate, delete)
- `/admin/courses/:courseId` — CourseEditor.tsx (all course metadata, completion rule,
  trainer assignment, thumbnail, module authoring + reordering, Markdown, materials,
  schedule/pass marks, roster, duplicate, delete)
- `/admin/reports` — AdminReports.tsx (stats, course performance table, score distribution bars, Export CSV)
- `/admin/settings` — AdminSettings.tsx (account, portal configuration, sign out)

### Phase 3 — course/module authoring + roster (shipped and applied)

One shared screen, `src/pages/shared/CourseEditor.tsx`, serves both authoring routes:

- Admin: edit course title/description, assign a trainer, add/edit/delete modules,
  reorder them, edit Markdown reading content and due dates, add/remove trainees on the
  roster, and delete the course.
- Trainer: the same screen, but only courses with `courses.trainer_id = auth.uid()` are
  editable. Any other course opens read-only with an explicit notice.
- Module reordering calls the `reorder_modules(course_id, uuid[])` RPC when it exists and
  falls back to per-row position updates on projects that have not run the migration.
- `fix-phase3-authoring.sql` is applied; `scripts/verify-phase3.mjs` passes for admin and
  trainer accounts.

### Phase 4 — authoring studio (code complete, SQL pending)

`fix-phase4-authoring.sql` adds the columns, `module_attachments`, the two storage buckets
and the `duplicate_course` RPC. The application is written against it; run the migration
before deploying this phase.

What the studio now does:

- **Course metadata**: title, description, category, status (draft/published/archived),
  completion rule (all modules + final / all modules / final only), trainer assignment
  (admin), cover thumbnail (upload or URL), duplicate, delete.
- **Modules**: create, rename, reorder, delete; estimated duration, passing score,
  prerequisite-lock toggle, fixed due date or `+N days after enrolment` schedule.
- **Content**: split-pane Markdown editor with a live sanitized preview (`marked` +
  `DOMPurify`), video by upload (MP4/WebM/MOV, private bucket, signed URLs) or validated
  YouTube/Vimeo/Loom/direct-file link, and per-module attachments (upload or external link).
- **Quizzes**: module passing score syncs to the linked quiz on save; duplicate copies
  module and final quizzes, questions and private answer keys.
- **Trainee viewer**: dynamic question/material counts, resolved relative due dates,
  attachments card, and Previous/Next module stepper that respects the prerequisite lock.
- Storage paths are always `courses/<courseId>/{videos|attachments|thumbnails}/<file>`.
  Duplicated courses share storage objects; a file is only deleted when no row references
  it after a successful save. Repository and storage-level deletes do not sweep orphaned
  files, so a manual storage cleanup is still possible.

### NOT built yet — still `PagePlaceholder`

None. Every nav route in all three portals now renders a real page
(verified by loading all 15 routes and confirming the placeholder marker is absent).

`src/App.tsx` wires built pages through a `pageOverrides` map keyed by role + exact path:

```tsx
const pageOverrides: Partial<Record<Role, Record<string, ReactElement>>> = {
  admin: { '/admin/users': <AdminUsers />, ... },
  trainer: { '/trainer/courses': <TrainerCourses />, ... },
};
```

To build a page: create `src/pages/<role>/<Name>.tsx`, import it in `App.tsx`, add its
route to `pageOverrides[role]`. Nothing else needs touching.

## 5. Database (live data)

Tables used by the app: `profiles`, `courses`, `modules`, `enrollments`,
`quizzes`, `questions`, `question_keys`, `quiz_attempts`, `quiz_answers`,
`module_progress`, `module_video_progress`, `module_attachments`, `portal_settings`.
(`lessons`, `assignments`, `attendance` and `questions_bank` exist in the project but are
not used by the app.)

Live rows at the last Phase 2 check (13 Dec 2026): 5 profiles (Alex, Nila, Vaseegaran,
Priya, Abhishek), 1 course ("Workplace Communication & Professional Etiquette"),
4 modules, 3 enrollments (Alex, Nila, Vaseegaran), 5 quizzes (4 module quizzes + 1 final assessment),
50 questions, 1 passed module (`Module 1` with `best_score = 100`), and 3 completed
Module 1 attempts for Alex (10%, 100%, 100%). Demo content was reseeded in December
2026; always read counts from the database rather than trusting these numbers
long-term.

Important columns:

- `profiles`: id (= auth user id), role (`admin|trainer|trainee`), full_name, is_active,
  created_at
- `courses`: id, title, description, trainer_id, created_at, category, thumbnail_url,
  status (`draft|published|archived`, default `published`), completion_rule
  (`modules|final|modules_and_final`, default `modules_and_final`)
- `modules`: id, course_id, title, content, video_url, position, due_date, due_days
  (relative schedule used only when due_date is null), duration_minutes,
  prerequisite_lock (default true), passing_score (default 80)
- `module_attachments`: id, module_id, title, file_path (private bucket path) XOR
  external_url, mime_type, size_bytes, position, created_at
- `lessons`: id, module_id, title, content, position (legacy, unused)
- `enrollments`: id, user_id, course_id, enrolled_at
- `quizzes`: id, course_id, module_id, title, quiz_type (`module|final`), passing_score,
  time_limit_minutes, created_at
- `questions`: id, quiz_id, text, options (jsonb **array of plain strings**), position
- `question_keys`: question_id (PK), correct_index — private; no client grants.
  Only the security-definer RPCs read it.
- `quiz_attempts`: id, quiz_id, user_id, score, passed, started_at, completed_at,
  expires_at, duration_seconds, total_questions, correct_count
- `quiz_answers`: id, attempt_id, question_id, selected_option, is_correct
- `module_progress`: id, user_id, module_id, passed, passed_at, best_score, attempts
- `module_video_progress`: id, user_id, module_id, watched_seconds, duration_seconds,
  percent, completed, completed_at, last_heartbeat_at, updated_at
- `portal_settings`: singleton row with feedback form URL / portal copy

Storage buckets (created by `fix-phase4-authoring.sql`):

- `course-assets` — private, 50 MB, video + document MIME types. Readable only by active
  users for files referenced by a non-draft course (staff see everything).
- `course-thumbnails` — public, 5 MB, PNG/JPEG/WebP.

Fixed ids: course `57474486-6b80-4983-9efb-31fcde9c6c29`.
See `HANDOFF` history / `git log` for older demo ids.

## 6. RLS — the important gotcha

RLS policies live in SQL files, not code. The user runs them in the Supabase SQL editor.

- `fix-rls.sql` — already applied. Staff = `exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','trainer'))`. Staff can read enrollments, attempts, answers and CRUD quizzes/questions.
- `fix-profiles-rls.sql` — **applied and verified.** Staff can read all profiles.
- `fix-admin-rls.sql` — **applied and verified** (twice: once for the policies, once
  after the grants were added). Adds `public.is_admin()`, admin insert/update/delete on
  courses, modules, lessons, enrollments, admin update on profiles, **plus the table
  privileges** (`grant insert, update, delete on courses/modules/lessons`,
  `grant delete on enrollments`). Without the grants the API returned
  "permission denied for table courses" regardless of RLS.
- `fix-profile-role-guard.sql` — **applied and verified.** A BEFORE UPDATE trigger on
  `public.profiles` blocks any `role` change made by a non-admin. It exists because the
  "Users can update own profile" policy allows a user to update any column of their own
  row, which let a trainee promote themselves to admin. Without it, self-promotion is
  possible via a direct API call.
- `fix-phase3-authoring.sql` — **applied and verified.** Adds
  `public.can_author_course(course_id)` (admin, or the course's assigned trainer),
  lets a trainer update their own course row without re-assigning it, and gives trainers
  insert/update/delete on modules and lessons for their courses. It also installs the
  atomic `reorder_modules(course_id, uuid[])` RPC.
- `fix-phase4-authoring.sql` — **pending, run before deploying Phase 4.** It:
  - replaces the course/module/quiz/question read policies so drafts are hidden from
    learners while staff still see everything;
  - redefines `can_author_course()` to require an active profile;
  - scopes quiz/question writes and the `create_quiz_with_questions` /
    `admin_set_question_key` RPCs to the course owner (closing the old blanket
    `is_staff()` gap);
  - makes `module_unlocked()` honour `prerequisite_lock` and `final_unlocked()` honour
    `completion_rule`;
  - creates and protects the two storage buckets and the `duplicate_course()` RPC.

Verified against the live database (all passing): admin insert course, admin delete
course, admin change role, admin edit name, trainee self-promote blocked, trainee edit
own name allowed, trainee insert course blocked, trainer insert course blocked.

When a page needs a write the current policies do not allow: add the policy to a new
`fix-*.sql` file, tell the user to run it, and make the page show the returned error
instead of crashing.

## 7. Code conventions (match these)

- Pages are one exported component per file, named after the route (`TrainerCourses`).
- Page layout: `DashboardHeading` → `StatCard` grid → content `Card`s.
- Desktop = table (`hidden overflow-x-auto lg:block`), mobile = stacked cards (`lg:hidden`).
- Every page: `loading` state, `error` state, empty state.
- Colors via Tailwind token classes only (`text-ink`, `text-muted`, `bg-surface`,
  `border-line`, `bg-subtle`, `text-accent`, `text-danger`, `bg-brand-soft`).
- Typography via `text-h1/h2/h3`, `text-label-m/label-s`, `text-body-m/body-s`, `text-caption`, `text-eyebrow`.
- Data loads in `useEffect` with a `cancelled` flag; supabase client is `src/lib/supabase.ts`.
- Use `supabase.from(...).select(...)` and cast the result to a local type.
- Never fake auth, never bypass role checks, never add a Supabase feedback table.

## 8. Open decisions

1. **Trainee Progress page — resolved.** Built using option (a): progress is derived
   from passed quizzes per course (no `lesson_progress` table). If the user later wants
   lesson-level tracking, add a `lesson_progress` table plus a "Mark complete" button on
   the materials page and switch `TraineeProgress.tsx` to read it.
2. **Mock-data dashboards — resolved.** `/trainer`, `/trainee` and `/admin` dashboards
   now read live Supabase data.
3. **Chunk size warning** on build (>500 kB bundle) — cosmetic, ignored so far.
4. **Nameless account `c361f7b0…` (admin role)** — the user said to leave it in place.
   It has no `full_name`, so the UI shows "Aron" derived from its email address.

## 9. What remains

1. **One optional SQL migration is pending** — run `add-profile-email.sql` in the
   Supabase SQL editor to show and search account emails on Admin → Users. The app works
   without it and shows an honest notice until it is applied.
2. **Phase 4 authoring is blocked on one SQL run** — apply `fix-phase4-authoring.sql`
   in the Supabase SQL editor, then deploy. Until it is applied, pages that select the new
   columns (`status`, `category`, `thumbnail_url`, `completion_rule`, `due_days`,
   `duration_minutes`, `prerequisite_lock`, `module_attachments`) will error, so do not
   push/deploy Phase 4 before the migration.
3. **Phase 4 browser verification** — after the migration, check admin duplicate/edit,
   trainer upload/attachment/Markdown, and the trainee stepper/relative-due/materials.
4. **Figma recreation** — done, see §10. Trainer Courses/Assessments/Trainees/Profile,
   Create quiz, Quiz results (page `1:4`); Admin Users/Courses/Reports/Settings
   (page `1:3`); Trainee Courses/Results/Progress/Profile (page `1:5`) all exist as
   1440×1024 visual frames built from real data. Mobile Admin, Trainee and Trainer
   screens all exist on page `1:6` (labels `06`–`19`).
5. **Optional** — lesson-level progress tracking (see §8.1).

## 10. Figma — deferred to the very end

The user asked that the four built pages (trainer Courses/Assessments/Trainees/Profile
and the admin pages) be recreated as visual design in Figma **after the whole portal
is finished**. Do not do this until the user says the portal is complete.

Figma file: `https://www.figma.com/design/j7JlqBmtuDxsZVlp3hrc6a` (fileKey `j7JlqBmtuDxsZVlp3hrc6a`).
Pages in the file: Design System, Authentication, Admin Portal, Trainer Portal,
Trainee Portal, Mobile Responsive. Desktop frames now exist for every built page, and the
Mobile Responsive page has the five originals plus Admin (four), Trainee (four) and
Trainer (six) frames. Anything new must reuse the design system on the Design System
page.

The Figma MCP server is connected. Required order for writing to the file:
1. `figma.create_session({ fileKey, description })` → keep the `sessionId`.
2. `figma.search_design_system(...)` before building anything.
3. Read `skill://figma/figma-use/SKILL.md` and `skill://figma/figma-generate-design/SKILL.md`
   via `opencode.read_mcp_resource` (the `skill` tool cannot load them).
4. Every `figma.use_figma` call must pass
   `skillNames: "resource:figma-use, resource:figma-generate-design"`.
5. For web app pages, also run `figma.generate_figma_design` against the same fileKey in
   parallel to get a pixel-accurate reference, then delete that capture afterwards.
6. `figma.use_figma` rules that matter: colors are 0–1 floats; load a font before editing
   text (`await figma.loadFontAsync`); use `figma.createAutoLayout()` for containers;
   return every created node id; set `figma.setCurrentPageAsync(page)` at most once per
   call; never call `figma.notify()`.

### Trainer Portal frames (created)

On page `1:4` (Trainer Portal), six frames were built from the `Trainer — Dashboard`
(`19:173`) chrome, all at 1440×1024 with real Supabase data:

| Frame | Node id | Position |
| --- | --- | --- |
| `Trainer — Courses` | `93:732` | x=80, y=2344 |
| `Trainer — Assessments` | `94:732` | x=80, y=3488 |
| `Trainer — Trainees` | `94:1221` | x=80, y=4632 |
| `Trainer — Profile` | `94:1680` | x=80, y=5776 |
| `Trainer — Create quiz` | `95:1108` | x=80, y=6920 |
| `Trainer — Quiz results` | `94:2426` | x=80, y=8064 |

Notes:
- The sidebar copy is detached per frame only so the active-nav dot can be moved;
  all other components/instances (Button, Badge, Stat Card, icons) stay linked.
- Header titles follow `getNavItem` (nested Create quiz / Quiz results show
  "Assessments"; the page H1 carries the full quiz title).
- Quiz results renders 8 of the 12 live attempts (static 1024px frame) and says
  "Showing 8 of 12 attempts"; the live page scrolls to all rows.
- Courses uses the app's `xl:grid-cols-2` course grid, so the single course card is
  half width and its long title truncates, as in the app.

### Admin Portal frames (created)

On page `1:3` (Admin Portal), four frames were built from the `Admin — Dashboard`
(`16:173`) chrome, all 1440×1024 below the dashboard (x=80):

| Frame | Node id | Position |
| --- | --- | --- |
| `Admin — Users` | `103:765` | x=80, y=1224 |
| `Admin — Courses` | `104:765` | x=80, y=2368 |
| `Admin — Reports` | `105:869` | x=80, y=3512 |
| `Admin — Settings` | `106:969` | x=80, y=4656 |

Notes:
- Header titles / sidebar active item follow each nav entry
  (Users, Courses, Reports, Settings); page H1 matches.
- Content fits inside the 948px viewport with no overflow (max content bottom: Users 757,
  Courses 625, Reports 508, Settings 622).
- The header account chip keeps the approved admin dashboard identity ("Abhishek B" /
  "Portal administrator" / AB). Admin Settings' own card shows the real account email
  (`abhishek.bachan@capacityconnect.co.in`, initials AB) because the nameless admin has no full name.

### Trainee Portal frames (created)

On page `1:5` (Trainee Portal), four frames were built from the `Trainee — Dashboard`
(`20:173`) chrome, all 1440×1024 below the dashboard (x=80):

| Frame | Node id | Position |
| --- | --- | --- |
| `Trainee — Courses` | `107:577` | x=80, y=3464 |
| `Trainee — Results` | `107:994` | x=80, y=4608 |
| `Trainee — Progress` | `107:1536` | x=80, y=5752 |
| `Trainee — Profile` | `108:826` | x=80, y=6896 |

Notes:
- Header titles / sidebar active item follow each nav entry
  (Courses, Results, Progress, Profile); page H1 is "My courses", "My results",
  "My progress", "Profile".
- Content fits with no overflow (max content bottom: Courses 825, Results 869,
  Progress 627, Profile 622).
- Data is the real Alex Raj record captured live (1 course, 16 attempts, 9 passed,
  56% pass rate, 57% average; 8 of 16 result rows in the static frame with an honest
  "Showing 8 of 16 attempts" footnote).
- The header and sidebar account chips were corrected from the dashboard's placeholder
  identity ("Alex Morgan" / "Trainee · TR-2041" / AM) to the real learner
  ("Alex Raj" / "Trainee" / AR) so the chrome matches the Profile card. The existing
  `Trainee — Dashboard` frame still shows the old placeholder and can be refreshed later.
- Admin Portal and the remaining dashboard chrome reuse the shared Design System
  components; sidebar instances are detached only to move the active-nav dot.

## 11. Mobile Responsive frames (created)

On page `1:6` (Mobile Responsive), the Admin frames were the first row built below the
original five mobile screens. Every built mobile frame is now the same fixed **390×844**
viewport as the originals. Older originals: Sign in `29:459` (80,160), Admin
overview `30:467` (550,160), Trainer overview `30:590` (1020,160), Trainee home
`34:545` (1490,160), Trainee course `34:667` (1960,160) — all 390×844.

| Frame | Node id | Position | Size |
| --- | --- | --- | --- |
| `Mobile — Admin Users` | `120:779` | x=80, y=1120 | 390×844 |
| `Mobile — Admin Courses` | `120:1094` | x=550, y=1120 | 390×844 |
| `Mobile — Admin Reports` | `121:799` | x=1020, y=1120 | 390×844 |
| `Mobile — Admin Settings` | `121:1028` | x=1490, y=1120 | 390×844 |

Section labels `06`–`09` sit 20px above each frame and 4px in from the frame's left edge
(`125:787`–`125:790`).

Notes:
- Chrome is the approved mobile chassis: status bar 44 + header 56 = top 100px, content
  fixed at 660px with 16px padding / 14px gap and clipped at the fold, tab bar 84px at
  `y = 760`. No frame grows vertically; longer pages show the top 844px like a real
  scroll viewport.
- Cards use the approved mobile styling (white, `#F0DDE0` stroke, radius 16); KPI grids
  are 2×2 via wrapped layout with 173×151 StatCards (pad 20, icon chip 34).
- Users shows all five real accounts with role/active/average badges, per-user role
  selects and deactivate links for non-admins. Settings uses compact dashboard-style
  KPIs (no icon chip) because the live 3-up StatCards overflow at 390px.
- Reports reflows the live horizontally scrolling 6-column table into a single course
  card (Enrolled 3 / Attempts 17 / Average 59% / Pass 59% + 42% completion bar) plus the
  score distribution bars (0–39: 7, 40–59: 0, 60–79: 0, 80–100: 10).
- Active tab: Users, Courses, Reports respectively. Settings has no active tab because
  Settings is not in the mobile nav (Overview, Users, Courses, Reports).
- All four audited: no squeezed auto-layout frames, no horizontal text overflow. Content
  below the fold is clipped by the fixed 660px content frame, matching the device viewport.

### Mobile Trainee frames (created)

A second mobile row sits 120px below the Admin row (y=2084), same fixed 390×844 size:

| Frame | Node id | Position | Size |
| --- | --- | --- | --- |
| `Mobile — Trainee Courses` | `129:789` | x=80, y=2084 | 390×844 |
| `Mobile — Trainee Results` | `129:1002` | x=550, y=2084 | 390×844 |
| `Mobile — Trainee Progress` | `133:854` | x=1020, y=2084 | 390×844 |
| `Mobile — Trainee Profile` | `133:1077` | x=1490, y=2084 | 390×844 |

Section labels `10`–`13` sit 20px above the row and 4px in from each frame's left edge
(`134:906`–`134:909`). Active tabs: Courses, Results and Profile; Progress has no active
tab because `/trainee/progress` is not one of the four mobile nav entries.

Notes (real live data, Alex Raj):
- Courses shows the one enrolled course, its full description, the 4/4/Unlocked stats
  band, four passed module rows with their quiz titles and Review links, and the final
  assessment with a full-width Start Final Assessment button.
- Results shows 16 attempts / 9 passed / 56% pass rate / 57% average and six of the 16
  live result rows, with an honest "Showing 6 of 16 attempts" footnote.
- Progress shows 4 of 4 modules passed, a full progress bar and the four passed modules
  with their quiz titles, plus Continue course.
- Profile uses compact 3-up KPIs and the real account (Alex Raj, `alexraj@…`, Trainee,
  member since 5 December 2026, Trainee portal).
- Live 390px issues found while capturing were fixed in the app in `0a55af3`:
  Trainee Courses had a 620px-wide course card (grid item min-width from the nowrap
  title) — the card now uses `min-w-0`; Trainee Progress module rows overflowed because
  the quiz badge could not shrink — the quiz title now stacks under the module title and
  truncates on small screens, with the badge only on `sm+`; Trainee Profile and Admin
  Settings used 3-up StatCards that spilled their labels — both now use the compact
  `MobileKpi` markup below `lg` and keep StatCards for desktop. Trainer Profile got the
  same KPI and truncation treatment.
- Audited: no squeezed auto-layout frames, no horizontal text overflow. Content below the
  fold is clipped by the fixed 660px content frame, matching the device viewport.
- Verified at a true 390px viewport by loading the pages in a 390×844 iframe. Setting
  `document.body.style.width` does **not** change media queries, so it cannot be used to
  test the `sm`/`lg` breakpoints.

### Mobile Trainer frames (created)

A third mobile row sits 120px below the Trainee row (y=3048), same fixed 390×844 size:

| Frame | Node id | Position | Size |
| --- | --- | --- | --- |
| `Mobile — Trainer Courses` | `145:936` | x=80, y=3048 | 390×844 |
| `Mobile — Trainer Review` | `145:1152` | x=550, y=3048 | 390×844 |
| `Mobile — Trainer Trainees` | `145:1368` | x=1020, y=3048 | 390×844 |
| `Mobile — Trainer Profile` | `148:1025` | x=1490, y=3048 | 390×844 |
| `Mobile — Create quiz` | `148:1190` | x=1960, y=3048 | 390×844 |
| `Mobile — Quiz results` | `151:1059` | x=2430, y=3048 | 390×844 |

Section labels `14`–`19` sit 20px above the row (y=3012) and 4px in from each frame's left
edge. Active tabs: Courses, Review, Profile, Review, Review. Trainees has **no** active tab
because `/trainer/trainees` is not one of the four mobile nav entries (Overview, Courses,
Review, Profile).

Notes (real live data, Priya):
- Courses shows 1 course / 4 modules / 8 lessons / 3 enrolled and the single course card
  with its full description, the four modules with due-date chips and the footer links.
  The long course title truncates to one line, exactly as the live `truncate text-h3`
  element does at 390px.
- Review shows 5 quizzes / 50 questions / 17 attempts / 59% average, the course filter and
  all five quizzes with their real pass-rate badges (M1 45%, M2–M4 100%, Final 67%).
- Trainees shows 3 enrolled / 17 attempts / 59% average and the three learners: Alex 57%
  (16 attempts), Nila no attempts, Vaseegaran 100% (1 attempt), each with four module
  status badges.
- Profile uses compact 3-up KPIs, the real Priya Nair account and `priya@…` email.
- Create quiz shows the course select (truncated value), time limit 30, quiz title and
  passing score 70 with one question block and four options.
- Quiz results shows the course/date filters, 11 attempts / 46% average / 5 passed / 10
  questions, and six of the 12 live attempt rows with an honest "Showing 6 of 12
  attempts" footnote.
- Live 390px issues found while capturing were fixed in `0f15aca`: Trainer Courses cards
  needed `min-w-0` and its description moved below the icon/title row; Create quiz and
  Quiz results selects needed `w-full min-w-0`; Quiz results' wide table now reflows into
  a mobile attempt-card list below `lg`.
- Verified at a true 390px iframe viewport: Courses, Trainees, Create quiz, Quiz results
  and Profile all report `body.scrollWidth` 390 with no non-ellipsis overflow.
- Audited: no squeezed auto-layout frames, no horizontal text overflow. Content below the
  fold is clipped by the fixed 660px content frame, matching the device viewport.

### Mobile 390px parity pass

Compared every frame against the live 390px app and corrected the remaining differences in
place:

- All 18 signed-in frames now show both header actions from `MobileHeader.tsx`: the bell at
  x=302 and the logout glyph at x=346 (right edge 370), with the logout recolored to
  `ink/400` to match the live muted button.
- Admin Users search and role filters now keep the live `w-[210px]` / `min-w-[140px]`
  widths, left-aligned in the card instead of stretching to the full card width.
- Sign in `29:459` now includes the live "Select role" select at `y=384`, the "At least 10
  characters" password hint, and the "Forgot password?" link stacked under the checkbox.
  The sheet continues past the 844px fold exactly like the live page, so the Microsoft
  button is partly visible and the footer sits below the fold.
- Trainee course `34:667` now highlights **Courses** instead of Home. Trainee Results
  course titles are fitted to their 290px rows with ending truncation. Trainer Courses
  keeps the full course title and truncates it with a real ellipsis at 174px.
- Re-audited all 19 frames: each is 390×844 with clipping on, exactly one tab bar, one
  active tab (or none where the route is not in the mobile nav), no text beyond a padded
  container, and header icons inside the right margin.

## 12. Git state

Branch `main`. Phases 1–3 are committed and deployed. The Phase 4 working tree is
uncommitted until `fix-phase4-authoring.sql` has been applied and the flows verified.
Run `git log --oneline` for the latest hashes; `git status` should be clean apart from
any new work.

## 13. Working agreement with the user

- Simple and quick, one thing at a time.
- Wait for approval before starting the next phase or the next page.
- If a design/frame does not exist in Figma, say so plainly instead of inventing it.
- Report honestly: state what is verified, what is mock, and what still needs the user's
  action (SQL, decisions).

## 14. Phase 2 log — server-side quizzes + real video tracking

**Shipped 13 Dec 2026.** Migration `fix-phase2-quizzes.sql` is applied to the live
project. No new environment variables or secrets are required.

What changed:

- Answer keys moved out of `questions` into private `question_keys`; `questions.options`
  is a jsonb array of plain strings. `questions` has no `correct_index` column.
- Quiz attempts, answer saving, grading and review now go through `security definer`
  RPCs only: `start_quiz_attempt`, `save_quiz_answer`, `submit_quiz_attempt`,
  `get_attempt_review`, plus `module_unlocked` / `final_unlocked`.
- Attempts resume from the stored `started_at` / `expires_at`; the deadline is enforced
  by the server, not the client timer. Submitting is idempotent.
- `record_video_progress(module_id, watched_seconds, duration_seconds)` clamps watch
  time, keeps the best value and marks the module watched at 90% of the video.
  `ModuleVideo.tsx` drives it from real YouTube IFrame API play/pause/heartbeat events.
  The video is informational and does not gate quizzes.
- Quiz authoring uses `create_quiz_with_questions` and `admin_set_question_key`
  (`scripts/fix-quiz-answers.mjs` re-seeds keys).
- Trainee results can open a specific attempt via
  `/trainee/courses/:courseId/results?attempt=<attempt_id>`; module attempts retry back
  to their module quiz, final attempts to `/final-quiz`. The no-query default still
  shows the final assessment, and an unknown attempt shows "Result not found".

Verified (13 Dec 2026):

- `node scripts/verify-phase2.mjs <email> <password>` as trainee and staff: no answer
  key exposure, `question_keys` and direct attempt/answer/progress writes denied, all
  Phase 2 RPCs present, `module_video_progress` readable.
- RPC flow: start → save 10 answers → reload (same attempt, answers and expiry) →
  submit (10%, failed) → review matches → resubmit idempotent. `module_progress` kept
  `passed = true`, `best_score = 100`.
- Video RPC: 30/300 = 10%, 400/300 clamped to 100% completed; locked module rejected.
- Browser: per-attempt module review, passed/failed review, missing-attempt state,
  default final state, quiz start/save/reload/submit at 100%, and the watched badge
  (100% watched) all render with no console errors.
- `npm run build` and `npm run lint` pass (only the 3 pre-existing `react(purity)`
  Date warnings and the >500 kB chunk warning).
- After the 13 Dec 2026 account recreation, `scripts/verify-phase2.mjs` passes for both
  Nila and Vaseegaran, and both see the enrolled course, 4 modules and unlocked Module 1.

## 15. Phase 3 log � course/module authoring + roster

**Shipped 13 Dec 2026.** `fix-phase3-authoring.sql` is applied. No new environment
variables or secrets are required.

What changed:

- Admins and the assigned trainer share `CourseEditor.tsx` for course details, modules,
  Markdown content, due dates, pass marks and the roster. `can_author_course()` plus
  trainer-specific RLS keeps a trainer inside their own course.
- Module order is persisted through the atomic `reorder_modules(course_id, uuid[])` RPC.
- Trainees see module-first content (video, Markdown reading, quiz) instead of the old
  lesson pages. `/courses/:courseId/materials` redirects to the course list.

## 16. Phase 4 log � authoring studio

**Code complete; pending SQL and deployment.** Run `fix-phase4-authoring.sql`, then
verify and deploy. No new environment variables are required: uploads use the existing
Supabase client and the two buckets created by the migration.

Files added:

- `src/lib/course.ts` � status/completion labels, completion rule, due-date resolution,
  lock helper, content counts, duration/byte formatting.
- `src/lib/storage.ts` � upload validation (size/extension/MIME fallback), public thumbnail
  URL, signed private asset URL, path detection and file removal; `validateVideoLink()`.
- `src/components/authoring/MarkdownEditor.tsx` � split-pane editor with sanitized preview.
- `src/components/authoring/ModuleAttachments.tsx` � upload/link/list/delete with shared-file
  reference counting.
- `src/components/authoring/CourseThumbnailField.tsx` � public thumbnail upload/URL/preview.

Files changed:

- `src/pages/shared/CourseEditor.tsx` � status/category/thumbnail/completion rule/trainer,
  duplicate, module duration/passing score/prerequisite lock/relative or fixed due date,
  Markdown editor, attachments, video upload with link validation, quiz pass-mark sync,
  deferred file cleanup, roster and delete.
- `src/components/trainee/ModuleVideo.tsx` � YouTube watch tracking retained, hosted file
  player, Vimeo/Loom embeds, signed URLs, watched badge. The end-of-video handler now
  credits only the final segment so seeking to the end cannot fake a full watch.
- `src/pages/trainee/ModuleView.tsx` � sanitized Markdown, materials card, resolved due
  date, dynamic quiz question count, Previous/Next stepper and lock state.
- `src/pages/trainee/TraineeCourses.tsx` � status/category/thumbnail, completion rule,
  prerequisite-aware continue link.
- `src/pages/trainee/TraineeDashboard.tsx` � relative due dates and "module" wording.
- `src/pages/trainer/TrainerCourses.tsx` � own courses only, thumbnails/status/category/
  duration, dynamic counts, duplicate, own-roster metric.
- `src/pages/trainer/CreateQuiz.tsx` � course list limited to the trainer's courses; unlock
  copy follows the course editor settings.
- `src/pages/admin/AdminCourses.tsx` � status/thumbnail/category/duration, duplicate,
  dynamic content count.

Verification so far: `npm run lint` passes with only the 3 pre-existing Date-purity
warnings; `npm run build` passes (with the >500 kB chunk warning). Live checks must wait
for the migration.
