# Tasks — Project Overview

## Quick Understanding

1. **What is this?** Tasks is a personal task and project management web app (inspired by Todoist) built with Next.js, React, and Supabase.
2. **Why does it matter?** It gives one user a fast, offline-capable workspace to capture tasks, prioritize them in a 2×2 Eisenhower matrix, and track projects across list, Kanban board, and Gantt views.
3. **What should I know?**
   - **Single-user today:** Every project belongs to one `owner_id` (`auth.uid()`). Team collaboration is planned for later and is **not** implemented yet.
   - **Local-first feel:** The app caches projects in `localStorage` and caches app pages via a Service Worker (`public/sw.js`), then syncs with Supabase in the background.
   - **Monorepo app:** Lives in `apps/tasks` and shares `@repo/ui` and `@repo/tokens` with `apps/habits`.
   - **Optional AI Brain Dump:** Turns messy notes into structured tasks via `/api/ai/brain-dump` (with a built-in mock extractor in dev/test mode).

---

## Problem & Target Users

- **Problem:** Personal task tools often lock Kanban boards, Gantt timelines, or AI capture behind paid subscriptions, or feel slow on mobile when every click waits on a server round-trip.
- **Target user:** An individual managing personal work and projects across desktop and mobile (including as an installed PWA).

---

## Existing Product Scope

| Area                                        | Status                  | Notes                                                                                                     |
| ------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Passwordless Email Auth + Dev Test Mode     | Implemented             | Supabase OTP/magic link + `tasks-test-mode` cookie in dev                                                 |
| Today View (2×2 Eisenhower Matrix)          | Implemented             | Overdue & today tasks, drag-and-drop between quadrants                                                    |
| Inbox & Custom Projects                     | Implemented             | Default non-deletable Inbox + user-created projects                                                       |
| Project List, Kanban Board & Gantt Timeline | Implemented             | Custom columns, drag-and-drop, subtasks, inline editing, start/due date ranges                            |
| Archive & Undo/Redo History                 | Implemented             | Archive/unarchive projects; 50-step in-memory undo/redo                                                   |
| Quick Add Project Suggestions               | Implemented             | `#` opens matching projects and a create-project option                                                   |
| Global Task Search & Duplicate Warnings     | Implemented             | Search active-project tasks from any authenticated page; Quick Add warns about exact or typo-close titles |
| Per-Task Time Tracking                      | Implemented             | Estimate (`=30m`), manual log, start/pause/reset timer, row pill + global running banner; persisted in task snapshot |
| CSV / Markdown Import & Export              | Implemented             | Export CSV/Markdown; import CSV (subtasks flatten on import)                                              |
| AI Brain Dump                               | Implemented             | Natural-language extraction via OpenAI-compatible API or dev mock                                         |
| Issue Reports / Feature Requests            | Implemented             | Signed-in users submit bugs or ideas and read all reports in one shared dialog (`public.issue_reports`)   |
| Offline PWA & Local Cache                   | Implemented             | Service worker (`public/sw.js`) + `localStorage` cache                                                    |
| Team Collaboration / Shared Projects        | **Planned (Not Built)** | Single `owner_id` only; no teams, invites, or permissions                                                 |

---

## Technology Stack (Verified)

| Layer             | Choice                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| Framework         | Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`)                                       |
| UI & Language     | React `19.3.0`, TypeScript `5`, Tailwind CSS `4`, ReUI + shadcn/ui + `@base-ui/react`                   |
| Shared Packages   | `@repo/ui` (`Button`, `Calendar`), `@repo/tokens` (`tokens.css` tokens + `.squircle` utility)          |
| Database & Auth   | Supabase (`@supabase/supabase-js` `2.119.0`, `@supabase/ssr` `0.12.7`) — Postgres + Realtime + OTP Auth |
| Dates & Parsing   | `date-fns` `4.4.0`, `chrono-node` `2.10.3`, `@date-fns/tz` `1.5.0`                                        |
| Drag & Drop       | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`                                              |
| Testing & Tooling | Vitest `5.1.0`, ESLint `9`, Prettier `3.10.1`, Turborepo, `pnpm@11.25.0`                                |

---

## Documentation Index

| Document                             | Purpose                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------- |
| [REQUIREMENTS.md](./REQUIREMENTS.md) | Current features, user workflows, business rules, and known gaps           |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System structure, data flow, Supabase sync, database, and deployment notes |
| [DECISIONS.md](./DECISIONS.md)       | Key technical and product choices and their trade-offs                     |
| [TASKS.md](./TASKS.md)               | Current technical debt, bugs, and maintenance backlog                      |
| [CHANGELOG.md](./CHANGELOG.md)       | Recent verified change history from Git                                    |
| [AGENTS.md](../AGENTS.md)            | Rules and conventions for AI coding agents                                 |
| [HANDOVER.md](../HANDOVER.md)        | Earlier handover note (partially outdated — see [TASKS.md](./TASKS.md))    |
