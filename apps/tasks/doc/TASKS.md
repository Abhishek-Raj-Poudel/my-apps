# Tasks — Status, Technical Debt & Backlog

## Quick Understanding

1. **What is this?** A verified list of known gaps, technical debt, and maintenance items in `apps/tasks`.
2. **Why does it matter?** Keeps bugs and architectural limits visible without mixing them into future team-collaboration plans.
3. **What should I know?**
   - **Pending DB migrations:** `20261213000000_optimize_project_sync.sql` and `20261227000000_task_time_tracking.sql` must be applied to the remote Supabase project if not already pushed.
   - **Base schema missing from git:** Initial `CREATE TABLE` and RLS SQL for `projects`, `project_columns`, and `tasks` is not in `supabase/migrations/`.
   - **Legacy root docs:** stale planning files (`HANDOVER.md`, `PLAN.md`, `ISSUE.md`, `FEATURE_PLAN.md`, `todoist-clone.html`) were removed from `apps/tasks`; keep durable context in `apps/tasks/doc/`.

---

## Current Focus

- Stabilize single-user PWA, sync performance, and documentation baseline before future team collaboration work.

## In Progress

- None.

## Recently Addressed

- Added per-task time tracking (estimate via `=` shortcut, manual log, start/pause/reset timer, row time pill, global running-timer banner) with migration `20261227000000_task_time_tracking.sql` (b4fd41d).
- Removed stale root planning/prototype files and unused Tiptap deps from `apps/tasks` to shrink the codebase without behavior changes.
- Added global search for active-project tasks and advisory exact/typo-close duplicate warnings in Quick Add.
- Fixed project snapshot ordering so tasks move to valid status columns before removed columns are deleted (`20261217000000_fix_project_columns_fk.sql`).
- Quick Add `#` suggestions select existing projects or create a new project.
- Task rows show start and due dates together, including completed tasks.
- Added shared bug/feature reports: one dialog in the sidebar profile menu and mobile "More actions" menu, backed by `public.issue_reports` and a `pnpm reports:list` triage script.

## Next Up

- [ ] **Apply time tracking migration:** Confirm `supabase/migrations/20261227000000_task_time_tracking.sql` is applied on the live Supabase project (`NEEDS VERIFICATION`).
- [ ] **Verify remote Supabase migration status:** Confirm `supabase/migrations/20261213000000_optimize_project_sync.sql` is applied on the live Supabase project (`NEEDS VERIFICATION`).
- [ ] **Verify the latest project snapshot migration:** Confirm `20261217000000_fix_project_columns_fk.sql` is applied on the live Supabase project.
- [ ] **Capture base database schema in migrations:** Dump/export the initial `CREATE TABLE` statements and RLS policies for `projects`, `project_columns`, and `tasks` into `supabase/migrations/` so a fresh Supabase project can be bootstrapped from git.

## Backlog (Verified Technical Debt & Gaps)

- **CSV import loses subtask hierarchy:** `exportProjectCsv` writes a `parent` column, but `parseCsv` / `importTasksByProject` imports subtasks as top-level tasks (`lib/parse-csv.ts`, `lib/tasks/mutations.ts`).
- **In-memory rate limiter in Brain Dump:** `hits` `Map` in `app/api/ai/brain-dump/route.ts` is per-process and resets on server restart/cold start.
- **In-memory undo/redo history:** `undoStack` / `redoStack` in `lib/tasks/store.ts` are lost on page refresh.
- **Offline write queue is in-memory:** `pendingWrites` in `lib/tasks/store.ts` holds async closures; if the user closes the browser tab while offline with unsynced edits, those pending writes are not persisted to IndexedDB/localStorage for replay on next launch (though the edited state itself _is_ in `localStorage` cache).
- **Single-key `localStorage` cache:** `tasks.projects.cache.<userId>` stores all projects in one JSON string; very large task histories could eventually approach browser `localStorage` limits (~5MB).
- **Project-level snapshot locking:** `save_project_snapshot` locks/versions at the whole-project level (`revision`), which will cause frequent conflicts if multiple users edit different tasks in the same project later.
- **Missing UI/component tests:** Unit tests cover `lib/` (`54` tests across `9` files), but there are no automated component/E2E tests for views, drag-and-drop, or `sw.js`.
- **Root `pnpm test` in offline environments:** `packageManager: "pnpm@11.25.0"` causes Corepack/pnpm signature checks to fail when offline; running `./node_modules/.bin/vitest run` directly works offline.

## Blocked

- None.

## Next Session

- Apply `supabase/migrations/20261227000000_task_time_tracking.sql` to the hosted Supabase project so estimate/timer fields sync.
- Apply `supabase/migrations/20261221000000_issue_reports.sql` to the hosted Supabase project; until then the report dialog shows an inline error.
- Add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (server-only) to let `pnpm reports:list` fetch reports for triage.
- Verify `20261213000000_optimize_project_sync.sql` is applied in Supabase.
- Export base schema + RLS policies from Supabase into `supabase/migrations/`.
