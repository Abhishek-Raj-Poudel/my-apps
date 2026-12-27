# Tasks — Technical Architecture

## Quick Understanding

1. **What is this?** How `apps/tasks`'s frontend, Next.js server layer, client store, and Supabase backend fit together.
2. **Why does it matter?** Understanding the client-store + snapshot-RPC pattern is essential before changing sync or adding multi-user features.
3. **What should I know?**
   - **Module-level store:** All UI reads from a custom `useSyncExternalStore` store in `lib/tasks/store.ts`, not React Query or Redux.
   - **Coarse-grained sync:** Edits are optimistic in memory + `localStorage`, then persisted per project via a single Postgres RPC (`save_project_snapshot`).
   - **Single subscription:** `AppShell` owns the initial Supabase load and the single Realtime channel (`project-changes:<userId>`).
   - **Base schema missing from repo:** `supabase/migrations/` only contains incremental migrations (`20261109...` onward); the initial `CREATE TABLE` and RLS policies live in the remote Supabase project (**NEEDS VERIFICATION**).

---

## System Overview

```mermaid
flowchart LR
  Browser["Browser / PWA (React 19 + localStorage + sw.js)"]
  Next["Next.js 16 App Router (SSR Auth Gate + /api/ai/brain-dump)"]
  SupaAuth["Supabase Auth (OTP / Claims)"]
  SupaDB["Supabase Postgres (projects, project_columns, tasks + RPC)"]
  SupaRT["Supabase Realtime (postgres_changes on projects)"]
  AI["OpenAI-Compatible LLM API"]

  Browser -- "Page / API requests" --> Next
  Next -- "getClaims / exchangeCode" --> SupaAuth
  Next -- "POST /api/ai/brain-dump" --> AI
  Browser -- "SELECT + save_project_snapshot RPC" --> SupaDB
  SupaRT -- "Revision updates" --> Browser
```

---

## Application Structure

| Directory / File                                                                                         | Responsibility                                                                                  |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `app/layout.tsx`, `app/globals.css`                                                                      | Root HTML, fonts/tokens (`@repo/tokens`), `Toaster`, `SwRegister` (`.squircle` utility comes from `@repo/tokens`)     |
| `app/page.tsx`, `app/auth/callback/route.ts`                                                             | Sign-in entry point and Supabase OTP code exchange                                              |
| `app/(app)/layout.tsx`                                                                                   | Server auth gate (`getViewer()`), redirects unauthenticated users to `/`, mounts `AppShell`     |
| `app/(app)/today`, `inbox`, `archive`, `projects/[projectId]`                                            | Route pages rendering client views (`TodayView`, `InboxView`, `ArchiveView`, `ProjectView`)     |
| `app/api/ai/brain-dump/route.ts`                                                                         | Server endpoint for AI task extraction (auth, rate limit, RLS project check, LLM call)          |
| `proxy.ts`, `lib/supabase/proxy.ts`                                                                      | Next.js request proxy refreshing Supabase auth session cookies                                  |
| `components/app/shell.tsx`, `mobile-dock.tsx`                                                            | Authenticated chrome: collapsible sidebar, project CRUD, dialogs, single sync/Realtime owner    |
| `components/views/`                                                                                      | Route-level client views (`TodayView`, `InboxView`, `ProjectView`, `ArchiveView`)               |
| `components/task-list.tsx`, `task-board.tsx`, `task-gantt.tsx`, `task-dialog.tsx`, `add-task-dialog.tsx` | 2×2 matrix and project board, Gantt chart, task detail modal, and Quick Add project suggestions |
| `components/ui/`, `components/reui/`                                                                     | shadcn/ui and ReUI primitives (`Kanban`, `Gantt`, `Sidebar`, `Dialog`, etc.)                    |
| `lib/tasks/`                                                                                             | Core client architecture: `model.ts`, `domain.ts`, `store.ts`, `mutations.ts`, `index.ts` (includes per-task time tracking fields/helpers)       |
| `lib/issue-reports.ts`, `components/issue-reports/`                                                      | Shared bug/feature reports: browser-client queries and the single dialog + provider             |
| `scripts/list-issue-reports.mjs`                                                                         | Admin CLI to fetch all reports using a server-only service role key                             |
| `lib/supabase/`                                                                                          | Browser (`client.ts`), Server (`server.ts`), and Proxy (`proxy.ts`) Supabase clients            |
| `public/sw.js`                                                                                           | Service Worker for offline static assets and stale-while-revalidate page shell                  |
| `supabase/migrations/`                                                                                   | Incremental SQL migrations (`20261109`–`20261227`)                                              |

---

## Frontend & State Architecture

- **State management:** Custom external store in [lib/tasks/store.ts](../lib/tasks/store.ts) exposed via `useProjects()`, `useSyncStatus()`, and `useTaskHistory()` (`useSyncExternalStore`).
- **Search:** Global task search and Quick Add duplicate suggestions are pure local projections of the hydrated project tree (`lib/task-search.ts`); they add no database queries or API contracts.
- **Mutation flow:**
  1. UI calls a helper in [lib/tasks/mutations.ts](../lib/tasks/mutations.ts) (e.g., `updateTask`, `addTask`, `moveTask`).
  2. Mutation builds a new `Project[]` array and calls `commit(next)`.
  3. `commit()` records undo history, updates `projects` in memory, notifies React subscribers, saves to `localStorage` (`tasks.projects.cache.<userId>`), and enqueues a background Supabase write.
- **Write coalescing & retry:**
  - `enqueueWrite` replaces any _queued_ (not-yet-running) write for the same `projectId` so rapid clicks don't spam Postgres.
  - Failed network writes retry with exponential backoff (`2s` → `30s`) and automatically retry on `window` `online`.
  - Revision conflicts (`40001` / `"changed on another device"`) drop the conflicted write, store the label in `sessionStorage`, and prompt the user to reload.

---

## Backend & Database Architecture

### Supabase Communication

- **Reads:** `fetchProjectsFromSupabase(userId)` runs 3 parallel queries (`projects`, `project_columns`, `tasks`) once per session (or on explicit retry / remote Realtime change).
- **Writes:** `writeProjectSnapshot` calls the Postgres RPC `save_project_snapshot(p_project, p_expected_revision, p_sort_order)`. Deletions call `supabase.from("projects").delete().eq("id", id)`.
- **Realtime:** `AppShell` subscribes once to `postgres_changes` on `public.projects` (`filter: "owner_id=eq." + userId`). It only triggers a reload if an incoming `revision` is newer than the local `revisions` map after in-flight writes finish.

### Known Tables & Columns (Verified from Queries & Migrations)

| Table                    | Known Columns                                                                                                                                  | Notes                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `public.projects`        | `id`, `owner_id`, `name`, `is_default`, `archived`, `sort_order`, `revision`                                                                   | `replica identity default`; `owner_id` ties project to `auth.uid()` |
| `public.project_columns` | `project_id`, `key`, `label`, `position`                                                                                                       | Ordered board columns per project                                   |
| `public.tasks`           | `id`, `project_id`, `parent_id`, `title`, `description`, `status_key`, `priority`, `labels`, `has_dates`, `start_date`, `due_date`, `estimate_minutes`, `time_spent_seconds`, `timer_started_at`, `position` | Recursive subtasks via `parent_id`; time fields added by `20261227000000_task_time_tracking.sql`                                  |
| `public.issue_reports`   | `id`, `user_id`, `type`, `title`, `body`, `page_url`, `created_at`                                                                             | Created by `20261221000000_issue_reports.sql`; shared read access   |

> [!WARNING]
> **NEEDS VERIFICATION:** The initial `CREATE TABLE` statements, primary/foreign key definitions, and Row-Level Security (RLS) policies for `projects`, `project_columns`, and `tasks` are **not** stored in `apps/tasks/supabase/migrations/`. Incremental migrations are stored in the repository.

`20261217000000_fix_project_columns_fk.sql` replaces the snapshot RPC to upsert status columns before task writes and remove obsolete columns after task writes, preserving the `(project_id, status_key)` foreign key during column edits.

### Issue Reports

Reports do **not** go through the project store, the snapshot RPC, or a route handler.
`lib/issue-reports.ts` uses the browser Supabase client directly: `listIssueReports()`
reads every report (RLS: `select` to `authenticated`, `true`), and
`submitIssueReport()` checks the signed-in user with `auth.getUser()` before inserting
(RLS: `insert` with `user_id = auth.uid()`). One `ReportDialogProvider` is mounted in
`AppShell`; the sidebar menu item and the mobile "More actions" menu both call its
`openReport()`. For triage outside the browser, `pnpm reports:list` calls the same table
with the service role key, which bypasses RLS by design.

### Indexes (Added in `20261213000000_optimize_project_sync.sql`)

- `projects_owner_sort_idx` on `public.projects (owner_id, sort_order)`
- `project_columns_project_pos_idx` on `public.project_columns (project_id, position)`
- `tasks_project_pos_idx` on `public.tasks (project_id, position)`

---

## Authentication & Authorization

- **Auth:** Supabase passwordless OTP (`signInWithOtp` → `/auth/callback` → `exchangeCodeForSession`).
- **Session check:** `proxy.ts` refreshes cookies via `supabase.auth.getClaims()`. `lib/viewer.ts` reads `getClaims()` for `claims.sub` as `userId`.
- **Authorization:** Postgres RLS policies (on remote DB, **NEEDS VERIFICATION**) + `security invoker` on `save_project_snapshot` (`auth.uid()`).

---

## Local Development & Build

- **Required env vars** (see [.env.example](../.env.example)):
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - Optional for AI Brain Dump: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_FALLBACK_MODEL`
- **Commands (from `apps/tasks` or repo root via `turbo`):**
  - `pnpm dev` — start Next.js dev server
  - `pnpm build` — production build (`next build`)
  - `pnpm test` — Vitest unit tests (`vitest run`)
  - `pnpm check-types` — TypeScript check (`tsc --noEmit`)
  - `pnpm lint` — ESLint (`eslint`)
- **Deployment:** **NEEDS VERIFICATION** — no `Dockerfile`, `vercel.json`, or CI/CD workflow files exist in the repository.
