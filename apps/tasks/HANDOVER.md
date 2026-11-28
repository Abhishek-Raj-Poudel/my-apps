# Tasks — Project Handover

## 1. What this project is

Tasks is a personal task and project management web app intended to provide a Todoist-like workflow without a paid subscription. A person signs in with their email, creates projects, and organizes work as tasks on simple project boards. The app is designed to be used from desktop and mobile browsers, including installation as a Progressive Web App (PWA).

The main product ideas are:

- **Today** is a prioritized list of unfinished work that has started or is scheduled to start today. It includes tasks whose deadline is later if their start date means they should be worked on today.
- **Inbox** is the built-in default project. It cannot be deleted and is shown separately from user-created projects.
- **Projects** contain configurable board columns (initially To do, Doing, Done), tasks, and nested subtasks.
- **Task details** are edited inline and saved automatically. A task can have a description, priority, labels, status, and date range.
- **Cross-device use** relies on Supabase Auth and Postgres. Supabase Realtime signals that a project changed on another device, then the client reloads its latest project data.

This is a single-user-per-account product today. It does not currently model shared projects, collaborators, reminders/notifications, comments, or task assignments.

## 2. Main user workflows

### Sign in

The production app uses Supabase passwordless email authentication. A user submits an email address, receives a one-time code or magic link through Supabase, and returns to the app after verification. The app exchanges the callback code for a session and reads the signed-in user's ID from validated auth claims.

### Add a task

The quick-add dialog starts compact and reveals more options as the user types. It supports natural-language parsing for task dates, priority, project, and labels where supported by the parser. The user can also select options through the dialog's pickers. Tasks can be created in the current project or Inbox. The CSV import is available from the add-task flow.

### Work from Today

Today traverses tasks and nested subtasks across projects, hides completed work, and excludes items with dates explicitly disabled. It includes work whose start date is today or earlier. Items are ordered by priority (High, Medium, Low, None), then deadline, then start date and title. The status dropdown can move an item between the project's columns.

### Work in a project

A project page presents a kanban board and a Gantt-style timeline. Tasks can be moved between columns; columns and projects can be reordered. Users can create and remove board columns and can create, reorder, rename, and delete projects. Inbox is treated specially and is not deletable.

### Edit task details

Selecting a task opens the task-detail dialog. It has a main pane for title, optional description, and nested subtasks, and a properties pane for project, date, status, and priority. Changes are optimistic and persisted automatically. The dialog supports task navigation, duplicate, copy-link, move-to-project, and delete actions. Its open task is reflected in the URL as `?task=<task-id>`, which permits direct links and browser navigation.

### Import and export

CSV import accepts a `title` column and can group rows into projects using the `project` column. It matches projects by name and creates missing projects. A default project name can be supplied for rows with no project value. The importer supports description, priority, start, due, has_dates, status, and labels. Dates use `YYYY-MM-DD`; labels are separated with semicolons. The `parent` column is currently an export aid and is not consumed by the importer, so exported subtasks are imported as top-level tasks.

CSV export is available for the active project and includes its tasks and nested subtasks. The export includes a `parent` title column to show each subtask's parent relationship, though that hierarchy is not restored by import yet.

## 3. Technology and repository layout

- **Next.js 16.4.4** App Router, React 19, and TypeScript.
- **Tailwind CSS 4** and the existing ReUI/shadcn-style component library for the interface.
- **Supabase** for email authentication, Postgres storage, row-level security, and Realtime.
- **dnd-kit** for drag-and-drop board/project ordering.
- **chrono-node** and date-fns for natural-language and date handling.
- **Vitest** for unit tests.
- **pnpm** is the package manager (`pnpm@12.15.0` is declared in `package.json`).

Useful areas of the codebase:

| Path                                                                          | Responsibility                                                                                                         |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `app/page.tsx`                                                                | Root route; checks local test mode, Supabase configuration, and signed-in user before rendering the app or sign-in UI. |
| `app/auth/callback/route.ts`                                                  | Exchanges the Supabase email callback code for a session.                                                              |
| `app/(app)/layout.tsx`                                                        | Auth gate + `AppShell` (sidebar, mobile dock, add-task dialog).                                                        |
| `app/(app)/today/page.tsx`, `inbox/page.tsx`, `projects/[projectId]/page.tsx` | Route pages rendering `TodayView`, `InboxView`, `ProjectView`.                                                         |
| `app/layout.tsx`                                                              | Root metadata, global styles, and app-level providers.                                                                 |
| `app/manifest.ts`                                                             | PWA manifest.                                                                                                          |
| `app/(app)/error.tsx`, `not-found.tsx`, `app/not-found.tsx`                   | Route-level error/404 UI.                                                                                              |
| `components/app/shell.tsx`                                                    | Main authenticated shell: sidebar, project CRUD UI, dialogs, mobile dock wiring.                                       |
| `components/views/today-view.tsx`, `inbox-view.tsx`, `project-view.tsx`       | Per-route view clients (data load, task list/board/gantt, dialogs).                                                    |
| `components/task-board.tsx`                                                   | Kanban board and task/column interactions.                                                                             |
| `components/task-gantt.tsx`                                                   | Project timeline/Gantt view.                                                                                           |
| `components/add-task-dialog.tsx`                                              | Progressive quick-add UI and import entry point.                                                                       |
| `components/csv-import-dialog.tsx`                                            | CSV file upload, parsing, validation, and import UI.                                                                   |
| `components/task-dialog.tsx`                                                  | Task detail view and inline editing.                                                                                   |
| `components/task-pickers.tsx`                                                 | Shared project, date, status, and priority picker pieces used by task flows.                                           |
| `components/sign-in-form.tsx`                                                 | Passwordless sign-in form and development test-mode entry.                                                             |
| `components/sign-out-button.tsx`                                              | Sign-out action used in the profile dropdown.                                                                          |
| `lib/tasks/index.ts`                                                          | Barrel exports for the tasks domain/store/mutations API.                                                               |
| `lib/tasks/model.ts`                                                          | Types and constants (`Task`, `Project`, columns, priorities).                                                          |
| `lib/tasks/domain.ts`                                                         | Date/parse/sort/selectors (no store/mutation imports).                                                                 |
| `lib/tasks/store.ts`                                                          | Client store, persistence, Supabase sync/realtime, pending writes.                                                     |
| `lib/tasks/mutations.ts`                                                      | Task/project mutations and writes via `commit`.                                                                        |
| `lib/parse-task-input.ts`                                                     | Pure quick-add natural-language parser.                                                                                |
| `lib/parse-task-input.test.ts`                                                | Parser unit tests.                                                                                                     |
| `lib/supabase/`                                                               | Browser, server, and proxy Supabase clients/session handling.                                                          |
| `supabase/migrations/`                                                        | Incremental SQL changes that augment the existing Supabase schema.                                                     |
| `public/icons/`                                                               | PWA app icons.                                                                                                         |

The root `README.md` is the app quickstart; this handover is the app-specific guide.

## 4. Data model

### In-app model

The client works with a project tree:

- A `Project` has an ID, name, default-project flag, ordered board columns, and top-level tasks.
- A `Task` has a title, optional description and labels, status key, priority, a date-only start value, optional date-only due value, a `hasDates` flag, and optional child tasks.
- Child tasks use the same task shape recursively. In Postgres they are stored in the `tasks` table and associated to their parent by `parent_id`.
- Priority values are `1 = High`, `2 = Medium`, `3 = Low`, `4 = None`.
- Dates are local calendar dates in `YYYY-MM-DD` form. They are not timestamps; do not convert them through UTC when persisting or displaying them.
- Board columns are project-specific. New projects start with `todo`, `doing`, and `done`; status keys are stored on tasks.

### Supabase tables used by the app

The app expects the initial schema to have been created in the Supabase project. The relevant columns are:

- `projects`: `id`, `owner_id`, `name`, `is_default`, `sort_order`; the repository migration adds `revision`.
- `project_columns`: `project_id`, `key`, `label`, `position`.
- `tasks`: `id`, `project_id`, `parent_id`, `title`, `description`, `status_key`, `priority`, `labels`, `has_dates`, `start_date`, `due_date`, `position`.

Foreign keys and delete behavior should ensure child records cannot be detached from their project. The exact base table and RLS creation SQL is not committed in this repository; it was created separately in the Supabase dashboard/SQL editor. Keep that setup documented or add a reviewed baseline migration before rebuilding the Supabase project from scratch.

## 5. Persistence and cross-device synchronization

`lib/tasks.ts` is the central data boundary.

1. The app loads the signed-in user's projects and associated columns/tasks from Supabase.
2. Database rows are reconstructed into nested task trees using `parent_id`, ordered by `position`.
3. UI actions update the client store optimistically so the interface responds immediately.
4. Writes are queued and serialized. The current persistence operation sends a full project snapshot to the `save_project_snapshot` Postgres RPC.
5. The RPC checks the expected project revision, updates the project and its columns/tasks transactionally, and increments the revision. A stale revision produces a conflict error rather than silently overwriting another device's newer project.
6. Failed writes are surfaced to the user with a toast/retry path.
7. Supabase Realtime listens for changes to the user's `projects` rows. A notification prompts the client to reload the latest snapshot from the database.

The snapshot approach makes nested updates simpler, but writes replace the task/column rows for that project in one transaction. For future work, preserve the revision checks and ensure every task field is serialized in the RPC. Large projects or frequent concurrent edits may eventually motivate per-row writes or a more formal conflict-resolution model.

The old localStorage key `tasks.projects` is used for legacy migration behavior. Development test mode uses a separate key, `tasks.test.projects`, and therefore does not read or write the authenticated user's cloud data.

## 6. Supabase setup and security

### Environment variables

Copy `.env.example` to `.env.local` for local development and set:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Only the public project URL and **publishable** key belong in the browser. Never put a Supabase service-role/secret key in a `NEXT_PUBLIC_` variable or ship it to the client.

### Authentication configuration

In Supabase Auth settings:

1. Enable email OTP/magic-link sign-in.
2. Set the production Site URL to the deployed custom domain.
3. Allow the exact local, preview, and production redirect URLs that the app uses, including the `/auth/callback` path as required by the Supabase configuration.
4. Configure a production SMTP provider (the project has been configured to use Resend) and verify the sending domain and sender identity.
5. Test a fresh sign-in, expired link behavior, sign-out, and sign-in on another device.

The email provider controls whether a user sees an OTP code, a magic link, or both based on the Supabase email template and auth settings. Callback handling is in `app/auth/callback/route.ts`.

### Row-level security

Enable RLS on every exposed application table. Policies should ensure:

- A user can select/insert/update/delete projects only when `owner_id = auth.uid()`.
- A project column or task is accessible only if its `project_id` points to a project owned by `auth.uid()`.
- The snapshot RPC is `SECURITY INVOKER`, requires an authenticated user, and uses the expected-revision guard.
- Anonymous users cannot execute the snapshot RPC. The migration grants execution to `authenticated` only.

Test policies with two separate accounts and while signed out. The application code is not a substitute for database policies.

### Realtime

`supabase/migrations/20261110000000_enable_project_realtime.sql` enables full replica identity and adds `public.projects` to the `supabase_realtime` publication. Realtime uses project row changes as a signal; the app then reloads all project data. If cross-device updates stop appearing, confirm the migration succeeded, Realtime is enabled for `projects`, the signed-in user owns the row, and both devices are connected to the same Supabase project/account.

## 7. Database migrations

The files under `supabase/migrations/` are **incremental** migrations for a database that already has its base tables and policies. Apply them in timestamp order:

1. `20261109000000_project_snapshot_sync.sql` — adds project revisions and creates `save_project_snapshot`.
2. `20261109010000_task_labels.sql` — adds task labels and updates the snapshot RPC.
3. `20261109020000_task_descriptions.sql` — adds task descriptions and the `has_dates` flag, and updates the RPC to persist them.
4. `20261110000000_enable_project_realtime.sql` — enables the project Realtime publication.

The base projects/columns/tasks tables and RLS policies are not represented by a baseline migration in this repo. Do not assume running these four files alone creates a fresh working database. Preserve an export of the existing schema/policies and consider adding a clean, reviewed baseline migration for future environments.

## 8. Development and verification

Install dependencies and run the app:

```bash
pnpm install
cp .env.example .env.local
# Fill in the Supabase URL and publishable key in .env.local
pnpm dev
```

Available package scripts:

```bash
pnpm dev       # Start Next.js development server
pnpm build     # Create the production build
pnpm start     # Serve the production build
pnpm lint      # Run ESLint
pnpm test      # Run Vitest unit tests
```

`pnpm test` currently runs the committed unit tests, including the task-input parser tests. Also use `pnpm lint` and `pnpm build` before deployment. After UI edits, verify the affected flows in a real browser; compilation alone does not confirm dialogs, focus, mobile layout, or Supabase behavior.

Next.js agent instructions in `AGENTS.md` require consulting the installed Next.js documentation under `node_modules/next/dist/docs/` before changing framework APIs. ReUI instructions are in `.agents/skills/reui/SKILL.md`; follow the repository's semantic tokens and installed components for UI work.

## 9. Development test mode

The sign-in screen offers a local test-mode entry only when `NODE_ENV === "development"`. It sets a `tasks-test-mode` cookie and renders the same app shell with local-only data. Test mode:

- avoids Supabase auth, network reads/writes, and Realtime subscription;
- persists to `localStorage` key `tasks.test.projects`;
- is useful for checking UI and interactions without repeatedly requesting email links;
- is not a staging environment and does not prove cloud persistence, RLS, auth, or cross-device sync;
- is unavailable in production because the server only honors the cookie in development.

Use the profile menu's exit action to leave test mode. Clear the `tasks.test.projects` localStorage key in browser devtools if you want a clean test dataset.

## 10. Deployment and mobile use

Deploy as a standard Next.js application (the production deployment has used Vercel). Configure the same two public Supabase environment variables in the deployment environment, set the custom domain in the hosting provider, and add that domain to Supabase Auth's Site URL/redirect allowlist. Apply database migrations before routing users to code that depends on the new columns or RPC behavior.

The PWA manifest is served from `app/manifest.ts` and app icons live in `public/icons/`. On a phone, open the HTTPS production URL in the browser and use its “Add to Home Screen” / “Install app” action. The installed app uses the same Supabase account and cloud data as desktop. This is a responsive web app/PWA; it is not a native iOS or Android application. A reliable internet connection is needed for cloud reads, writes, and cross-device updates. Local test mode remains local to a browser/device.

## 11. Current product boundaries and follow-up opportunities

Known boundaries in the current implementation:

- No reminders, push notifications, recurring tasks, comments, task assignment, or collaboration.
- CSV import does not rebuild subtask nesting from the exported `parent` column.
- Base schema and RLS setup are currently external to repository migrations.
- Cross-device sync refreshes a whole project snapshot after a project row event; it is not a keystroke-level collaborative editor.
- Test mode checks local UI behavior only and is intentionally separate from the cloud account.
- Date fields are date-only values. Avoid changing them to timestamps unless the product defines timezone behavior explicitly.

Reasonable next maintenance steps are to commit a baseline schema/RLS migration (after comparing it with the live Supabase project), add end-to-end coverage for auth and task editing, and implement a deliberate policy for CSV subtask hierarchy if round-trip export/import is desired.

## 12. Troubleshooting guide

### Email sign-in returns an error or lands on the wrong host

- Check Supabase Site URL and redirect URL allowlist, including the current custom domain.
- Check the email template's redirect target and that `/auth/callback` is allowed.
- Confirm SMTP sender/domain verification and inspect the provider's delivery logs.
- If the link has expired, request a new one.

### Project loads empty or cloud writes fail

- Check `.env.local` / deployment environment variable names and values.
- Confirm the user is signed in to the expected Supabase project.
- Inspect browser console and server logs for Postgres/RLS errors.
- Confirm base tables, columns, policies, and all incremental migrations are present.
- A revision conflict means the project changed elsewhere; reload the latest project state and retry the edit.

### Other device does not show updates

- Confirm both devices use the same account and production backend.
- Check the Realtime migration/publication and network connection.
- Refresh the page to distinguish a Realtime notification issue from a persistence issue.

### Test data appears missing

- Confirm the app is in development test mode and the browser has not cleared localStorage.
- Test-mode data is stored under `tasks.test.projects`; it does not sync between devices or appear in Supabase.

### Task has no deadline in Today

Today includes unfinished tasks based on their start date, not only their due date. Check that the task has dates enabled and its start date is today or earlier. A missing due date is allowed and sorts after dated tasks at the same priority.

---

For implementation changes, start with `lib/tasks.ts` for persistence/data behavior, then update the relevant feature component. Keep UI state optimistic but maintain Supabase revision handling, RLS assumptions, date-only semantics, and the Inbox invariant.
