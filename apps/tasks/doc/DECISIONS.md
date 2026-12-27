# Tasks — Architectural & Product Decisions

## Quick Understanding

1. **What is this?** A record of key technical and product choices already made in `apps/tasks`.
2. **Why does it matter?** Knowing _why_ things are built this way prevents accidentally breaking sync, dates, or shared UI when extending the app.
3. **What should I know?**
   - **Project-snapshot RPC** (`save_project_snapshot`) was chosen over per-task REST updates for atomic tree + column saves.
   - **Local calendar dates (`YYYY-MM-DD`)** avoid timezone day-shifts across devices.
   - **Custom external store + `localStorage` cache** avoids heavy client state libraries while enabling instant PWA startup.
   - **Shared `@repo/tokens` & `@repo/ui`** tie `apps/tasks` and `apps/habits` to one visual system.
   - **Task time tracking** is stored on each task (`estimateMinutes`, `timeSpentSeconds`, `timerStartedAt`) and synced via the existing project snapshot.

---

## Decision Log

### 1. Project-Level Snapshot RPC (`save_project_snapshot`)

- **Decision:** Persist changes by sending the full `Project` JSON tree to a single Postgres RPC (`save_project_snapshot`) with an optimistic `revision` check.
- **Why:** Atomic saves of project metadata, columns, and nested subtasks without partial tree states (`HANDOVER.md`, `20261109000000_project_snapshot_sync.sql`).
- **Alternatives:** Row-level `INSERT`/`UPDATE`/`DELETE` per task from the browser (**NEEDS CONFIRMATION** if evaluated earlier).
- **Consequences:**
  - Simple client queue and optimistic conflict detection (`40001`).
  - Originally deleted & re-inserted all rows on every edit (causing high Postgres CPU); later optimized in `20261213000000_optimize_project_sync.sql` to upsert only changed tasks.
  - **Future impact:** Coarse-grained project-level locking will need finer-grained task mutations when multiple users edit the same project concurrently.
- **Status:** Active.

### 2. Local Calendar Dates (`YYYY-MM-DD`) Instead of Timestamps

- **Decision:** Store `start` and `due` as `date` columns in Postgres and `YYYY-MM-DD` strings in TypeScript (`lib/tasks/domain.ts`).
- **Why:** Prevents tasks from shifting a day forward/backward across UTC timezones (`HANDOVER.md`).
- **Consequences:** No time-of-day scheduling or reminders yet.
- **Status:** Active.

### 2a. Show Task Date Ranges in Rows

- **Decision:** Task rows show the start and due date together when both are set, including for completed tasks.
- **Why:** Both ends of a task's schedule should be visible without opening its detail dialog.
- **Status:** Active.

### 3. Custom `useSyncExternalStore` Store + `localStorage` Cache

- **Decision:** Use a module-level store (`lib/tasks/store.ts`) backed by `localStorage` (`tasks.projects.cache.<userId>`) instead of Redux, Zustand, or TanStack Query.
- **Why:** Zero extra dependencies, synchronous `useLayoutEffect` hydration before first paint, and offline PWA reads (**NEEDS CONFIRMATION** on original library evaluation).
- **Consequences:**
  - Very fast cold starts and route transitions.
  - `localStorage` is synchronous and size-limited (~5MB); very large workspaces could eventually hit storage limits.
- **Status:** Active.

### 4. Single-Owner Data Model (`owner_id`)

- **Decision:** Every `projects` row has one `owner_id` (`auth.uid()`), and Realtime filters by `owner_id=eq.<userId>`.
- **Why:** Built for personal task management first.
- **Consequences:** Team collaboration will require a membership/role model, updated RLS policies, and updated Realtime filters.
- **Status:** Active (temporary until team phase).

### 5. Manual Service Worker (`public/sw.js`) Over Workbox / Plugins

- **Decision:** Write a small custom `public/sw.js` registered in production by `SwRegister`.
- **Why:** Works directly with Next.js 16 Turbopack without build-plugin configuration (**NEEDS CONFIRMATION**).
- **Consequences:** Easy to read and debug; relies on bumping `CACHE_VERSION` when changing caching rules.
- **Status:** Active.

### 6. Shared Monorepo Design System (`@repo/tokens` + `@repo/ui`)

- **Decision:** Share CSS design tokens and UI primitives (`Button`, `Calendar`) with `apps/habits` via `packages/tokens/tokens.css` and `packages/ui`.
- **Why:** Keep both personal productivity apps visually consistent (`748ad25`).
- **Update (`b626a76`):** Replaced global `* { corner-shape: squircle }` with a reusable `.squircle` utility (progressive `superellipse` + radius compensation) and explicit `--r` on selected surfaces (buttons/cards/dialogs/task surfaces). Base `--radius` changed from `0.875rem` to `0.7rem`.
- **Consequences:** Changing `packages/tokens/tokens.css` or `packages/ui` affects both `apps/tasks` and `apps/habits`; squircle is opt-in per component, not global.
- **Status:** Active.

### 7. OpenAI-Compatible Server Endpoint for AI Brain Dump

- **Decision:** Call an OpenAI-compatible `/chat/completions` endpoint from a Next.js Route Handler (`/api/ai/brain-dump`) with a dev mock fallback.
- **Why:** Keeps `AI_API_KEY` off the client, supports Gemini/Groq/OpenRouter via env vars, and allows local testing without a key (`.env.example`, `lib/ai/extract.ts`).
- **Consequences:** In-memory rate limiter (`hits` `Map` in `route.ts`) resets on server restart and does not share state across multiple serverless instances.
- **Status:** Active.

### 8. Local Task Search and Advisory Duplicate Matching

- **Decision:** Search the hydrated task tree, including subtasks and completed tasks, and compare Quick Add titles with normalized Damerau–Levenshtein similarity.
- **Why:** Keep search immediate and duplicate warnings useful without changing the database or blocking intentional duplicates.
- **Consequences:** Archived projects are omitted; descriptions and semantic synonyms are not searched.
- **Status:** Active.

### 9. Issue Reports as a Plain Supabase Table, No API Route

- **Decision:** Bug/feature reports live in `public.issue_reports`. Reads and writes use the browser Supabase client; RLS grants all signed-in users read access and lets a user insert only their own row. A separate admin script uses a service role key for offline triage.
- **Why:** Reports are small, independent of the project snapshot, and meant to be collected for one person (plus a few testers) to review. A dedicated route handler would duplicate auth checks RLS already performs.
- **Consequences:** Reports are visible to every signed-in user; there is no status/workflow field yet. The migration must be applied manually to the hosted Supabase project, and the service role key must stay server-side.
- **Status:** Active.

### 10. Per-Task Time Tracking in the Project Snapshot

- **Decision:** Store time tracking on each `Task` as `estimateMinutes` (nullable), `timeSpentSeconds` (accumulated, default 0), and `timerStartedAt` (nullable ISO timestamp while running). Quick-add uses `=` for estimate (`=30m`, `=2h`, `=1h30m`) because `~` is already start-date syntax.
- **Why:** Supports the core workflow (estimate, manual log, start/pause timer) without adding a separate timer table or background worker. `timerStartedAt` makes a running timer survive reload/sync; elapsed time is derived in UI.
- **Alternatives:** Separate `time_entries` table, server-side timer, or local-only timer state.
- **Consequences:**
  - New fields must stay mapped in `Task`, normalization, Supabase select/load, and `save_project_snapshot` (`20261227000000_task_time_tracking.sql`).
  - Cross-device simultaneous timer starts follow last-write-wins snapshot semantics.
  - `Stop` is modeled as pause/accumulate; reset clears accumulated time.
- **Status:** Active.
