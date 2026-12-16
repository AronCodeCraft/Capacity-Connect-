<div align="center">

# Capacity Connect

**A secure, role-driven Learning Management System for modern workplace training**

[![Live Deployment](https://img.shields.io/badge/Live-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://capacity-connect-indol-nine.vercel.app/)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%7C_Auth_%7C_Storage-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)

<br />

<img src="docs/screenshots/sign-in.png" alt="Capacity Connect sign-in screen" width="900" />

</div>

---

## Overview

**Capacity Connect** is a production-oriented digital training platform built to deliver structured workplace learning across three dedicated portals: **Trainee**, **Trainer**, and **Admin**. The platform combines a modern React front end with a Supabase-backed data layer to provide secure authentication, role-based access control, course delivery, assessment workflows, learner progress tracking, and operational administration within a single cohesive system.

The application is engineered with an emphasis on **security, maintainability, and real-world LMS workflows**—including Row Level Security (RLS) enforcement, server-side learning logic via PostgreSQL RPCs, protected media delivery, and a resilient Progressive Web App experience.

## Key Capabilities

### Learning Experience
- **Role-based portals** for trainees, trainers, and administrators with isolated navigation and permissions.
- **Structured course delivery** with modules, attachments, video learning, and gated progression.
- **Assessment engine** supporting quiz delivery, attempt tracking, answer persistence, scoring, and review workflows.
- **Progress intelligence** including module completion, video watch progress, and course-level completion signals.
- **Certificates & recognition** workflows (issuance, template configuration, and verification-ready data model).

### Administration & Operations
- **Course authoring & management** for publishing, curriculum organization, enrollments, cohorts, and media.
- **Cohort-based learner management** for grouping, enrollment, and training operations at scale.
- **Notification system** with in-app delivery, read-state tracking, preferences, and realtime updates.
- **Portal configuration** backed by database settings (e.g., feedback/support configuration) rather than hardcoded client values.
- **Audit-friendly backend design** using SQL migrations, RPCs, and policy-driven access control.

### Platform Quality
- **Secure-by-default data access** through Supabase Auth + PostgreSQL RLS policies.
- **Performance-conscious UX** with shared auth/profile context, guarded routing, and optimized client delivery.
- **PWA support** with installability, service worker caching strategy, offline-aware behavior, and update handling.
- **Responsive, accessible UI** aligned to a consistent design token system and production styling standards.

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | ![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white) | Component-driven, type-safe application architecture |
| **Build Tooling** | ![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white) | Fast local development and optimized production builds |
| **Styling** | ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white) | Utility-first, token-consistent responsive UI |
| **Routing** | ![React Router](https://img.shields.io/badge/React_Router-7-CA4245?logo=reactrouter&logoColor=white) | Role-aware client-side routing and guarded navigation |
| **Backend Platform** | ![Supabase](https://img.shields.io/badge/Supabase-Platform-3FCF8E?logo=supabase&logoColor=white) | Managed Postgres, Auth, Storage, Realtime, and Edge Functions |
| **Database** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Managed-4169E1?logo=postgresql&logoColor=white) | Relational data model, RPCs, constraints, and RLS policies |
| **Authentication** | ![Supabase Auth](https://img.shields.io/badge/Supabase-Auth-3FCF8E?logo=supabase&logoColor=white) | Secure email/password auth and session management |
| **Storage** | ![Supabase Storage](https://img.shields.io/badge/Supabase-Storage-3FCF8E?logo=supabase&logoColor=white) | Managed object storage for course media, attachments, submissions, and certificates |
| **Deployment** | ![Vercel](https://img.shields.io/badge/Vercel-Hosting-000000?logo=vercel&logoColor=white) | Production hosting, SPA rewrites, and edge delivery |
| **Quality Tooling** | ![Oxlint](https://img.shields.io/badge/Oxlint-Linting-4B32C3) ![TypeScript](https://img.shields.io/badge/tsc-Type_Checking-3178C6?logo=typescript&logoColor=white) | Static analysis and type safety checks |

## Architecture at a Glance

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        Capacity Connect (SPA)                       │
│  React + TypeScript + Vite + Tailwind + React Router               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ Trainee Portal│  │ Trainer Portal│  │ Admin Portal             │  │
│  └──────┬───────┘  └──────┬───────┘  └────────────┬─────────────┘  │
│         └─────────────────┴───────────────────────┘                 │
│                 Auth Context · Route Guards · PWA Shell             │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ Supabase JS Client (anon key + RLS)
┌───────────────────────────────▼─────────────────────────────────────┐
│                           Supabase Platform                         │
│  Auth  │  Postgres (tables, RPCs, RLS)  │  Storage  │  Realtime     │
│        │  migrations + policy enforcement│  buckets  │  notifications│
└─────────────────────────────────────────────────────────────────────┘
```

### Design Principles
- **Database-enforced authorization:** access rules are implemented in Postgres RLS policies, not trusted to the client.
- **Server-side learning logic:** critical quiz/progress/certificate operations are handled through SQL/RPC functions.
- **Separation of concerns:** role-specific UI flows share a common design system and typed data/service layer.
- **Operational traceability:** schema and platform changes are managed through ordered SQL migrations.

## Core Functional Modules

- **Authentication & Access Control:** secure sign-in, active-account enforcement, role resolution, and protected routes.
- **Course & Curriculum Management:** course metadata, modules, publishing states, media, and attachments.
- **Assessments:** quiz authoring, question delivery, attempt lifecycle, answer capture, submission, and review.
- **Learner Progress:** module completion, gated sequencing, and video progress persistence.
- **Cohorts & Enrollment:** cohort creation, membership, and course enrollment workflows.
- **Certificates:** template configuration, issuance records, and learner certificate access.
- **Notifications:** in-app notification feed, unread counts, preferences, and realtime delivery.
- **SCORM Support:** SCORM package metadata/import workflow (platform-managed).

## Repository Structure

```text
.
├── public/                  # Static assets, PWA manifest, service worker, icons
├── src/
│   ├── components/          # Reusable UI, auth guards, layout, domain components
│   ├── pages/               # Role-based route pages (admin / trainer / trainee / auth)
│   ├── lib/                 # Supabase client, auth, domain services, utilities
│   └── main.tsx             # Application bootstrap
├── supabase/
│   ├── migrations/          # Ordered, idempotent SQL migrations (schema/RPC/RLS/storage)
│   └── functions/           # Supabase Edge Functions
├── docs/                    # Design tokens, product notes, screenshots
├── vercel.json              # Deployment rewrites/headers configuration
└── package.json             # Scripts and dependencies
```

## Getting Started (Local Development)

### Prerequisites
- **Node.js** 20+ (LTS recommended)
- **npm** 10+
- A **Supabase** project (URL + publishable/anon key)

### 1) Install dependencies
```bash
npm install
```

### 2) Configure environment variables
Create a local environment file (`.env.local`) based on `.env.example`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-anon-key
```

> Use only the Supabase **publishable/anon key** in the client. Never expose service-role credentials in frontend code.

### 3) Apply database migrations
Migrations are versioned under `supabase/migrations/`.

- **Supabase SQL Editor:** run migrations in filename order (idempotent where designed).
- **Supabase CLI (authenticated/linked project):**
  ```bash
  npx supabase@latest link --project-ref <your-project-ref>
  npx supabase@latest db push
  ```

### 4) Run the application
```bash
npm run dev
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and produce a production build |
| `npm run lint` | Run static analysis (Oxlint) |
| `npm run preview` | Preview the production build locally |

## Security & Data Protection

- **Authentication:** Supabase Auth with persisted sessions and controlled sign-out cleanup.
- **Authorization:** PostgreSQL Row Level Security (RLS) policies enforcing role and active-account checks.
- **Least privilege:** client uses anon/publishable credentials; privileged operations are handled via controlled backend mechanisms (RPCs / Edge Functions).
- **Protected storage access:** storage buckets and object policies scoped for course media, attachments, submissions, and certificates.
- **Configuration hygiene:** environment-driven runtime configuration; no secrets committed to source control.

## Deployment

The application is deployed on **Vercel** as a single-page application.

- **Production URL:** https://capacity-connect-indol-nine.vercel.app/
- **SPA routing:** handled via `vercel.json` rewrites.
- **Build command:** `npm run build`
- **Output directory:** `dist`

## Quality Assurance

Recommended validation before release:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Roadmap (In Progress)

- Certificate public verification experience (`/verify/:certificateCode`)
- Unified user management and bulk CSV onboarding
- Assignments/submissions with rubric-based grading
- Live sessions and QR/PIN attendance workflows
- Hardened security headers and CI/CD automation

## License

This repository is maintained as a private/internal project for Capacity Connect training operations. Distribution and reuse should follow the organization’s policies.

---

<div align="center">
  <sub>Built for reliable, secure, and scalable workplace learning delivery.</sub>
</div>
#   C I   T e s t  
 