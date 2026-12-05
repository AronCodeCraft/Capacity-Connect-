# CAPACITY CONNECT — Handoff / Resume Brief

Written for the next coding AI agent taking over this project.
Read this file first, then `docs/design-tokens.md`, then start.

---

## 1. What this project is

CAPACITY CONNECT is a 3-role learning management system (LMS) for "Capacity Connect"
workplace training. Three portals share one design system and one Supabase database.

| Portal | Route prefix | Demo account |
| --- | --- | --- |
| Trainee (learner) | `/trainee` | `alex@capacityconnect.co.uk` |
| Trainer (teacher) | `/trainer` | `priya@capacityconnect.co.uk` |
| Admin | `/admin` | `aron@capacityconnect.co.uk` |

All demo accounts use password: `Capacity2026!`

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
  pages/trainee/             TraineeDashboard, CourseMaterials, QuizSession, CourseResults
create-schema.sql            canonical schema (run once in Supabase SQL editor)
fix-rls.sql                  full RLS reset (already applied)
fix-profiles-rls.sql         staff-read-all-profiles policy (USER MUST STILL RUN)
fix-admin-rls.sql            admin write policies (USER MUST STILL RUN)
docs/design-tokens.md        design tokens extracted from Figma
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
- `/trainee` dashboard (still uses Figma mock data — see §9)
- `/trainee/courses/:courseId/materials` — course content
- `/trainee/courses/:courseId/quiz` — quiz flow, timer, scoring, saves attempt + answers
- `/trainee/courses/:courseId/results` — score, pass/fail, answer review, Google Forms feedback CTA

**Trainer**
- `/trainer` dashboard (mock data)
- `/trainer/courses` — TrainerCourses.tsx
- `/trainer/assessments` — TrainerAssessments.tsx
- `/trainer/trainees` — TrainerTrainees.tsx
- `/trainer/profile` — TrainerProfile.tsx (name save tested and confirmed in DB)
- `/trainer/assessments/create` — CreateQuiz.tsx
- `/trainer/assessments/:quizId/results` — QuizResults.tsx

**Admin**
- `/admin` dashboard (mock data)
- `/admin/users` — AdminUsers.tsx (search, role filter, role dropdown, stats)
- `/admin/courses` — AdminCourses.tsx (stats, course cards, New course form, Delete)
- `/admin/reports` — AdminReports.tsx (stats, course performance table, score distribution bars, Export CSV)
- `/admin/settings` — AdminSettings.tsx (account, portal configuration, sign out)

### NOT built yet — still `PagePlaceholder`

| Route | Page | Notes |
| --- | --- | --- |
| `/trainee/courses` | Trainee Courses | list enrolled courses, real data |
| `/trainee/results` | Trainee Results | list own attempts, links to course results |
| `/trainee/profile` | Trainee Profile | account + sign out |
| `/trainee/progress` | Trainee Progress | **no data source exists** — see §8 |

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

Tables: `profiles`, `courses`, `modules`, `lessons`, `enrollments`, `quizzes`,
`questions`, `quiz_attempts`, `quiz_answers`. No feedback table by design.

Live rows right now: 3 profiles (Aaron admin, Priya trainer, Alex trainee), 1 course
("Workplace Communication"), 2 modules, 4 lessons, 1 enrollment (Alex),
1 quiz ("Workplace Communication Quiz", 15 min, 70% pass), 2 questions, 2 completed
attempts by Alex (both 100%).

Important columns:

- `profiles`: id (= auth user id), role (`admin|trainer|trainee`), full_name, created_at
- `courses`: id, title, description, trainer_id, created_at
- `modules`: id, course_id, title, position
- `lessons`: id, module_id, title, content, position
- `enrollments`: id, user_id, course_id, enrolled_at
- `quizzes`: id, course_id, title, passing_score, time_limit_minutes, created_at
- `questions`: id, quiz_id, text, options (jsonb), position
- `quiz_attempts`: id, quiz_id, user_id, score, passed, started_at, completed_at
- `quiz_answers`: id, attempt_id, question_id, selected_option, is_correct

Fixed ids: course `9ee96978-fc60-46b2-9cfb-14c6009b00ad`,
quiz `9a07cbd5-9b8f-48ff-a037-043ecbf9d581`,
Alex `1444048a-01f8-423d-9e25-2fafb456800e`,
Priya `c9b9ed62-5672-43e8-9ccf-c4c41f28199c`.

There is also a nameless leftover account `c361f7b0...` (admin role). The user was asked
whether to delete it; no answer yet.

## 6. RLS — the important gotcha

RLS policies live in SQL files, not code. The user runs them in the Supabase SQL editor.

- `fix-rls.sql` — already applied. Staff = `exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','trainer'))`. Staff can read enrollments, attempts, answers and CRUD quizzes/questions.
- `fix-profiles-rls.sql` — **user has NOT run it yet.** Adds `Staff read all profiles`. Admin reads all 3 profiles today; trainer reads only their own row, so `/trainer/trainees` shows "Trainee 1444048a" until it is applied.
- `fix-admin-rls.sql` — **user has NOT run it yet.** Adds `public.is_admin()` plus admin insert/update/delete on courses, modules, lessons, enrollments and update on profiles. Until applied, admin role changes / create course / delete course fail with a permission error.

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

1. **Trainee Progress page** — there is no `lesson_progress` table, so there is nothing
   to read. Options: (a) derive from quiz attempts only (read-only), (b) add a
   `lesson_progress` table plus a "Mark complete" button on the materials page.
   User has not chosen.
2. **Mock-data dashboards** — `/trainer` and `/trainee` dashboards still use hardcoded
   Figma-matching data (`TrainerDashboard.tsx`, `TraineeDashboard.tsx`). Trainer pages
   use live data. Wiring the dashboards to live data was offered but not approved.
3. **Chunk size warning** on build (>500 kB bundle) — cosmetic, ignored so far.

## 9. Next phase — Phase 5: Trainee portal (4 pages)

Build in this order, one page at a time, verifying each in the browser.

### `/trainee/courses`
- Cards or list of courses the trainee is enrolled in (join `enrollments` → `courses`).
- Per course: title, description, module count, lesson count, quiz count, enrolled date.
- Primary button "Continue learning" → `/trainee/courses/:courseId/materials`.
- If the trainee has a course with no enrollment row, show a friendly empty state
  (never fabricate courses).

### `/trainee/results`
- Own attempts only (`quiz_attempts` where `user_id = auth.uid()`).
- Columns: course title, quiz title, score, passed badge, completed date.
- Row click → `/trainee/courses/:courseId/results` (the existing CourseResults page).
- No attempts → empty state pointing at the courses page.

### `/trainee/profile`
- Copy the pattern of `src/pages/trainer/TrainerProfile.tsx` exactly, minus the
  teaching-summary stats (or with attempt/enrollment counts instead).
- Avatar, full name (editable, same save pattern), email, role, member since, sign out
  using `SignOutButton` from `components/auth/SignOutButton`.

### `/trainee/progress`
- Only after the decision in §8. If option (a): derive completion from attempts and
  present per-course/per-quiz progress using `ProgressBar`.

Then Phase 6 follow-ups: none outstanding beyond `fix-admin-rls.sql` being applied and
the nameless account question.

## 10. Figma — deferred to the very end

The user asked that the four built pages (trainer Courses/Assessments/Trainees/Profile
and the admin pages) be recreated as visual design in Figma **after the whole portal
is finished**. Do not do this until the user says the portal is complete.

Figma file: `https://www.figma.com/design/j7JlqBmtuDxsZVlp3hrc6a` (fileKey `j7JlqBmtuDxsZVlp3hrc6a`).
Pages in the file: Design System, Authentication, Admin Portal, Trainer Portal,
Trainee Portal, Mobile Responsive. Only dashboard frames exist (e.g. `Trainer — Dashboard`);
there are **no frames** for Courses, Assessments, Trainees, Profile, Users, Reports,
Settings. Anything new must reuse the design system on the Design System page.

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

## 11. Git state

Branch `main`. Last commit `deb642d Solved Supabase related issues`. **Nothing from this
work is committed** — all Phase 3–6 work is uncommitted in the working tree:

```
 M .env.example, fix-rls.sql, src/App.tsx,
   src/pages/trainee/CourseMaterials.tsx, src/pages/trainee/TraineeDashboard.tsx
?? fix-admin-rls.sql, fix-profiles-rls.sql, figma-export/
?? src/pages/admin/Admin{Users,Courses,Reports,Settings}.tsx
?? src/pages/trainee/CourseResults.tsx
?? src/pages/trainer/Trainer{Courses,Assessments,Trainees,Profile}.tsx
```

`figma-export/test.svg` is a throwaway import test — delete it before committing.

## 12. Working agreement with the user

- Simple and quick, one thing at a time.
- Wait for approval before starting the next phase or the next page.
- If a design/frame does not exist in Figma, say so plainly instead of inventing it.
- Report honestly: state what is verified, what is mock, and what still needs the user's
  action (SQL, decisions).
