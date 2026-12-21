# Tasks — Changelog

## Quick Understanding

1. **What is this?** A chronological record of verified changes in `apps/tasks` based on Git history and current source files.
2. **Why does it matter?** Gives a quick timeline of how the app evolved from initial scaffold to an offline-capable PWA.
3. **What should I know?**
   - Entries below are reconstructed from `git log -- apps/tasks` and verified against the current codebase.
   - Older commits prior to `82087c6` are not detailed here.

---

## Unreleased / Documentation Baseline (2026-12-21)

- Added shared bug/feature reports: a single dialog reachable from the sidebar profile menu and the mobile "More actions" menu, backed by a new `public.issue_reports` table with RLS, plus a `pnpm reports:list` triage script.

- Added authenticated global task search with `⌘K` / `Ctrl+K`, nested/completed task results, and Quick Add duplicate suggestions with an explicit **Add anyway** action.

- Fixed project snapshot ordering for the status-column foreign key, added Quick Add project suggestions for `#`, and showed task start/due ranges on active and completed task rows.
- Added comprehensive project documentation (`PROJECT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `TASKS.md`, `CHANGELOG.md`) and updated `AGENTS.md`.
- Made desktop sidebar collapsible (`collapsible="icon"`), added desktop `SidebarTrigger` and `SidebarRail` (`components/app/shell.tsx`).
- Added Priority (`1`–`4`) to the task right-click context menu and removed the checkbox priority dropdown (`components/task-list.tsx`).
- Added drag-and-drop between Eisenhower quadrants using `Kanban` (`2×2` grid via `sm:grid-cols-2`) and `patchForQuadrant`; removed the temporary Catch-all card and scoped Today to due/overdue tasks (`components/task-list.tsx`, `components/views/today-view.tsx`, `lib/task-row-utils.ts`).

## Recent Verified Git History

- **`46ff29a`** (`feat: Task canban improved`) — Kanban board improvements.
- **`6d99fef`** (`feat: save data locally now`) — Added `localStorage` project cache (`tasks.projects.cache.<userId>`), pre-paint hydration (`hydrateProjectsFromCache`), and stale-while-revalidate PWA navigation caching (`public/sw.js`).
- **`7637d06`** (`feat:quadrant change`) — Quadrant layout and logic updates.
- **`0e60fe6`** (`feat: some minor design change`) — Shared `@repo/tokens` radius (`0.875rem`) and `corner-shape: squircle` styling across `apps/tasks` and `apps/habits`.
- **`f2531dc`** (`fix: app fixed`) — Fixed PWA offline caching (`public/sw.js`), deduplicated Supabase loads/Realtime subscriptions into `AppShell`, coalesced in-flight writes, and added `20261213000000_optimize_project_sync.sql`.
- **`ef2534b` / `a382071` / `3dda92c` / `0b26acb` / `989ecfc`** — Added Eisenhower matrix view, priority colors/badges, archive support (`20261111000000_project_archive.sql`), and UI refinements.
- **`a63d58d`** (`feat(tasks): add sort, undo, and reported fixes`) — Added task sorting, undo/redo history, and route-level views.
- **`748ad25` / `1accc8c`** — Extracted shared `@repo/ui` (`Button`, `Calendar`) and `@repo/tokens` packages.
- **`82087c6`** (`feat: added tasks in project`) — Initial `apps/tasks` app addition to the monorepo.
