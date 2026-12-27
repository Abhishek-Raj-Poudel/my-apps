# Tasks — Current Requirements

## Quick Understanding

1. **What is this?** A snapshot of what `apps/tasks` actually does today, verified against source code.
2. **Why does it matter?** It separates working features from partial ones and planned future work (team collaboration).
3. **What should I know?**
   - **Today** only shows unfinished, dated tasks due today or overdue, grouped into 4 drag-and-drop Eisenhower quadrants.
   - **Inbox** is a special default project (`isDefault: true`) that cannot be deleted or archived.
   - **Offline-first writes** are optimistic in memory + `localStorage` and queued to Supabase via `save_project_snapshot`.
   - **Team collaboration** does not exist yet.

---

## Feature Modules

### 1. Authentication & Test Mode

- **Implemented:**
  - Passwordless email OTP / magic link via `supabase.auth.signInWithOtp` ([components/sign-in-form.tsx](../components/sign-in-form.tsx)).
  - Callback route exchanges code for a session ([app/auth/callback/route.ts](../app/auth/callback/route.ts)).
  - Development-only **Test Mode** (`tasks-test-mode=1` cookie) stores data in `localStorage` (`tasks.test.projects`) without Supabase ([lib/viewer.ts](../lib/viewer.ts)).
- **Not Implemented:** Passwords, OAuth providers, user profiles table, multi-user permissions.

### 2. Today View (Eisenhower Matrix)

- **Implemented:**
  - Filters across all non-archived projects for unfinished tasks where `hasDates !== false` and either `due < today` (overdue) or `start <= today && (due === null || due >= today)` ([lib/tasks/domain.ts](../lib/tasks/domain.ts)).
  - Groups tasks into a **2×2 Eisenhower Matrix** ([components/task-list.tsx](../components/task-list.tsx), [lib/task-row-utils.ts](../lib/task-row-utils.ts)):
    - **Do First:** Priority `1` or `2` AND urgent (`due` is overdue, today, or tomorrow).
    - **Schedule:** Priority `1` or `2` AND not urgent.
    - **Quick Wins:** Priority `3` or `4` AND urgent.
    - **Later:** Priority `3` or `4` AND not urgent.
  - Supports **drag-and-drop** between quadrants via `Kanban` + `patchForQuadrant`: updates priority (`2` or `3`) and/or due date (`today` or `today + 2 days`) only on the axis that changed.
  - Completed tasks collapse into a separate **Completed** section below the matrix.

### 3. Inbox & Project Management

- **Implemented:**
  - **Inbox** (`/inbox`) renders the default project (`isDefault: true`).
  - **Projects** (`/projects/[projectId]`): create, rename, reorder (drag-and-drop in sidebar), archive/unarchive (`/archive`), and delete (with confirmation dialog; Inbox cannot be deleted or archived).
  - Each project has two views on desktop: **List** (2×2 matrix) and **Timeline & Board** (Gantt chart + Kanban board). Mobile shows List only.
  - Custom board columns: add, reorder, and remove columns (tasks in a removed column move to an adjacent column).

### 4. Task Editing, Subtasks & Actions

- **Implemented:**
  - **Quick Add** (`AddTaskDialog`): natural-language parsing via `parseTaskInput` (`chrono-node` + regex) for dates, priorities (`p1`–`p4` / `!1`–`!4`), `#project`, `@label`, and `=estimate` (`=30m`, `=2h`, `=1h30m`) ([lib/parse-task-input.ts](../lib/parse-task-input.ts)); subtask quick-entry uses `parseQuick` with the same estimate token ([lib/tasks/domain.ts](../lib/tasks/domain.ts)).
  - Typing `#` in Quick Add offers matching existing projects and an option to create the typed project; arrows, Enter, Tab, and Escape work from the input.
  - Global task search opens from the authenticated sidebar or `⌘K` / `Ctrl+K`, searches title, project name, and labels across active projects including completed tasks and subtasks, and opens the selected task.
  - Quick Add warns about exact title matches and titles with at least 0.82 Damerau–Levenshtein similarity (normalized title length at least five); users can open a match or choose **Add anyway**. Archived projects are excluded.
  - Task rows show both start and due dates as a date-range label when both exist, including completed tasks.
  - **Per-task time tracking:** each task can store `estimateMinutes`, `timeSpentSeconds`, and `timerStartedAt` ([lib/tasks/model.ts](../lib/tasks/model.ts)). Task detail shows a Time section with estimate edit, live elapsed timer, Start/Pause, +15m/+30m manual logging, and Reset ([components/task-dialog.tsx](../components/task-dialog.tsx)). Task rows show a clickable time pill with the same quick controls; a global sticky banner in `AppShell` shows the currently running task and Pause ([components/task-list.tsx](../components/task-list.tsx), [components/app/shell.tsx](../components/app/shell.tsx)).
  - **Task Detail Dialog** (`?task=<id>`): inline title, TipTap rich-text/Markdown description, nested subtasks, date range picker, status selector, priority picker, label picker, duplicate, copy link, move to project, and delete.
  - **Row & Context Menu:** Checkbox toggles completion; right-click context menu edits Date, Priority (`1`–`4`), Labels, Move to project, and Delete.
  - **Undo / Redo:** In-memory stack (limit `50` entries), `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z`, and clickable History list in sidebar ([lib/tasks/store.ts](../lib/tasks/store.ts)).

### 5. AI Brain Dump

- **Implemented:**
  - Multi-line dump dialog ([components/ai/brain-dump-dialog.tsx](../components/ai/brain-dump-dialog.tsx)) sends text + current projects to `POST /api/ai/brain-dump`.
  - Server verifies project ownership against Supabase RLS, rate-limits (`12` requests / `60s` per user), and calls an OpenAI-compatible chat-completions API (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, optional `AI_FALLBACK_MODEL`).
  - In dev/test mode without `AI_API_KEY`, falls back to a local mock extractor ([lib/ai/mock.ts](../lib/ai/mock.ts)).
  - Preview UI lets the user review/edit drafts before committing them to the store.

### 6. Issue Reports & Feature Requests

- **Implemented:**
  - "Report an issue" in the sidebar profile menu and the mobile "More actions" menu opens one dialog with a submit form (type Bug/Feature, title, optional details) and a list of all reports, newest first ([components/issue-reports/issue-report-dialog.tsx](../components/issue-reports/issue-report-dialog.tsx)).
  - Every signed-in user can read all reports; a user can only insert reports attributed to themselves (RLS on `public.issue_reports`). The current page path is saved with each report for context.
  - Reports are written/read directly with the Supabase browser client ([lib/issue-reports.ts](../lib/issue-reports.ts)); no API route is involved. Submission is disabled in dev Test Mode, which has no real session.
  - `pnpm reports:list` prints all reports for offline triage using a server-only `SUPABASE_SERVICE_ROLE_KEY` ([scripts/list-issue-reports.mjs](../scripts/list-issue-reports.mjs)).
- **Setup required:** apply `supabase/migrations/20261221000000_issue_reports.sql` to the Supabase project; otherwise the dialog shows an inline error.

### 7. Import, Export & PWA

- **Implemented:**
  - **Export:** CSV and Markdown download per project or Inbox ([lib/export-tasks.ts](../lib/export-tasks.ts)).
  - **Import:** CSV import maps columns, creates missing projects, and updates or adds tasks ([lib/parse-csv.ts](../lib/parse-csv.ts)).
  - **PWA:** Web manifest ([app/manifest.ts](../app/manifest.ts)), install prompt ([components/install-button.tsx](../components/install-button.tsx)), Service Worker ([public/sw.js](../public/sw.js)), and `localStorage` cache (`tasks.projects.cache.<userId>`).
- **Partially Implemented / Known Limitation:**
  - CSV export includes a `parent` column, but CSV import does **not** rebuild parent-child subtask nesting (imported subtasks become top-level tasks).
  - Undo/redo history is in-memory only and resets on page reload.

---

## Business Rules (Verified in Code)

| Rule                                                                       | Where Enforced                                                 |
| -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Priorities are `1` (High), `2` (Medium), `3` (Low), `4` (None)             | `lib/tasks/model.ts`                                           |
| Setting priority to `1` without a `due` date auto-sets `due = start`       | `lib/tasks/mutations.ts` (`updateTask`)                        |
| `due` cannot be earlier than `start` (clamped to `start`)                  | `lib/tasks/mutations.ts` (`updateTask`)                        |
| Subtask `start`/`due` dates clamp inside parent's date range when added    | `lib/tasks/mutations.ts` (`addSubtask`)                        |
| Dates are local `YYYY-MM-DD` strings (never UTC timestamps)                | `lib/tasks/domain.ts`                                          |
| Default project (`Inbox`) cannot be deleted or archived                    | `lib/tasks/mutations.ts`, `components/app/shell.tsx`           |
| Optimistic concurrency uses `revision` on `projects` (`40001` on mismatch) | `supabase/migrations/20261213000000_optimize_project_sync.sql` |

---

## Non-Functional Requirements (Observed)

- **Instant load:** `AppShell` hydrates `localStorage` cache in `useLayoutEffect` before first paint; `sw.js` serves cached navigations stale-while-revalidate.
- **Security:** `AI_API_KEY` stays server-only; `BrainDump` re-verifies project IDs via Supabase RLS; `save_project_snapshot` runs as `security invoker` with `auth.uid()` check.
- **Mobile & Desktop:** Responsive layout (`md:` / `lg:` breakpoints), collapsible desktop sidebar (`collapsible="icon"`), and bottom mobile dock.
