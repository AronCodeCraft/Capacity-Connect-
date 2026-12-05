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
- `/trainee/courses` — TraineeCourses.tsx (enrolled courses, module/lesson/quiz counts, continue link)
- `/trainee/results` — TraineeResults.tsx (own attempts, score, passed/retake, links to course results)
- `/trainee/progress` — TraineeProgress.tsx (progress derived from passed quizzes per course)
- `/trainee/profile` — TraineeProfile.tsx (name save, account details, sign out)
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
2. **Mock-data dashboards** — `/trainer` and `/trainee` dashboards still use hardcoded
   Figma-matching data (`TrainerDashboard.tsx`, `TraineeDashboard.tsx`). Trainer pages
   use live data. Wiring the dashboards to live data was offered but not approved.
3. **Chunk size warning** on build (>500 kB bundle) — cosmetic, ignored so far.
4. **Nameless account `c361f7b0…` (admin role)** — the user said to leave it in place.

## 9. What remains

1. **All SQL is applied and verified** — nothing outstanding for the user to run.
2. **Figma recreation** — the last explicit task, described in §10. Do it now that the
   portal is complete: rebuild Trainer Courses/Assessments/Trainees/Profile, Admin
   Users/Courses/Reports/Settings and Trainee Courses/Results/Progress/Profile as
   visual design in the Figma file.
3. **Optional** — wire `/trainer` and `/trainee` dashboards to live Supabase data
   instead of the hardcoded Figma-matching arrays. Only do this if the user asks,
   because the current arrays are what match the Figma frames.
4. **Optional** — lesson-level progress tracking (see §8.1).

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
?? HANDOFF.md, fix-admin-rls.sql, fix-profiles-rls.sql
?? src/pages/admin/Admin{Users,Courses,Reports,Settings}.tsx
?? src/pages/trainee/CourseResults.tsx, Trainee{Courses,Results,Progress,Profile}.tsx
?? src/pages/trainer/Trainer{Courses,Assessments,Trainees,Profile}.tsx
```

## 12. Working agreement with the user

- Simple and quick, one thing at a time.
- Wait for approval before starting the next phase or the next page.
- If a design/frame does not exist in Figma, say so plainly instead of inventing it.
- Report honestly: state what is verified, what is mock, and what still needs the user's
  action (SQL, decisions).
