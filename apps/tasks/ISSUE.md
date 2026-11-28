# Review — phase D/E changes (2026-11-16)

Scope: the uncommitted changes on top of `c3226cd refactor(app): move routing to route
views with app shell`. That is the `lib/tasks.ts` split (phase D) plus `error.tsx`,
`not-found.tsx`, the project-delete confirm and the mobile export.

Checked against `PLAN.md`. The issue list below is kept as the review record; the status
table says what the follow-up changes actually fixed.

## Verification run

| Check                                      | Result                                                    |
| ------------------------------------------ | --------------------------------------------------------- |
| `npx tsc --noEmit --incremental false`     | pass                                                      |
| `npx eslint app components lib hooks`      | pass, no warnings                                         |
| `pnpm test`                                | pass, 6 files / 31 tests, no test file changed            |
| `pnpm build`                               | pass, `/today`, `/inbox`, `/projects/[projectId]` emitted |
| `curl /typo`, `curl /projects`             | 404 + `Go to Today` present                               |
| `git status package.json pnpm-lock.yaml`   | clean                                                     |
| `git status components/ui components/reui` | clean                                                     |

DoD boxes ticked in `PLAN.md` after the final check: 9 more. **72 ticked, 27 open.**

## Status of the 16 issues

| #   | Issue                             | Status                                                                                    |
| --- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Two mobile add buttons            | **fixed** — one per route; see new gap below                                              |
| 2   | Inbox has no Export               | **fixed** — Inbox now renders the export dialog                                           |
| 3   | Unmatched URLs skip custom 404    | **fixed** — `app/not-found.tsx`; shell chrome still absent there                          |
| 4   | Barrel exposes new symbols        | **fixed** — 52 exports in, 52 out; both extras removed                                    |
| 5   | ESLint warning                    | **fixed** — `onSelect` removed                                                            |
| 6   | `pathname` inference in shell     | **partial** — nav is `Link`; `pathname` still drives active state and `projectId` default |
| 7   | Keyboard shortcuts missing        | **open**                                                                                  |
| 8   | `beforeunload` only on Today      | **open** — removed from Today and still added nowhere                                     |
| 9   | Duplicate `<h1>`                  | **fixed** — shell header removed; one visible `<h1>` per route                            |
| 10  | Bootstrap/realtime duplicated     | **open**                                                                                  |
| 11  | `Dialog` instead of `AlertDialog` | **open**                                                                                  |
| 12  | `aria-current` values disagree    | **fixed** — `"page"` everywhere                                                           |
| 13  | `error.tsx` untested              | **open**                                                                                  |
| 14  | Stale `deleteTarget` on Cancel    | **open** — harmless; the next request overwrites it                                       |
| 15  | No new tests                      | **open**                                                                                  |
| 16  | Plan wording conflict             | **open**                                                                                  |

New gap from fix 1: `/today` no longer rendered `MobileAddTaskButton`. **Fixed** —
`TodayView` now renders the floating Add button, and the browser check confirms it opens
the quick-add dialog at 390 px.

## Final check (after `b14eb5e`, 2026-11-16)

`tsc`, `eslint`, `pnpm test` (31) and `pnpm build` pass. Browser run against the dev
server at 1280×800 and 390×844 in test mode:

- `/today`, `/inbox` and `/projects/<id>` each show exactly one visible `<h1>`; no console
  errors and no uncaught exceptions.
- Sidebar Today/Inbox/project entries are real `<a href>` elements; client navigation
  works; `aria-current="page"` is set.
- Add-task dialog opens from the desktop "Add task" item and the mobile floating button.
- Export opens the CSV/Markdown dialog on both a project and Inbox.
- Project delete works from the sidebar and from the edit dialog; the edit dialog closes
  before the confirm opens, and confirming returns to `/today`.
- `/typo` shows "Page not found." and its "Go to Today" link navigates correctly.
- At 390 px the floating Add and `⋯` buttons do not overlap (8 px gap) and clear the dock;
  the `⋯` menu opens upward.
- `@/lib/tasks` exports 52 names, identical to `c3226cd:lib/tasks.ts`.

## DoD summary

| Section                  | Passing | Notable open box                                     |
| ------------------------ | ------- | ---------------------------------------------------- |
| 1. Real routes           | 8 / 8   | —                                                    |
| 2. `pathname` parsing    | 4 / 5   | `projectId` still parsed in the shell                |
| 3. `task-app` split      | 4 / 7   | keyboard shortcuts, dialogs context                  |
| 4. Mobile dock           | 5 / 5   | —                                                    |
| 5. `lib/tasks` split     | 7 / 7   | —                                                    |
| 6. Unknown paths         | 4 / 5   | component still decides active state                 |
| 7. `error` / `not-found` | 3 / 5   | shell chrome absent on root 404; throw path untested |
| 8. `Link` navigation     | 3 / 6   | mobile dock and `router.push` paths remain           |
| 9. Project delete        | 6 / 6   | uses `Dialog`, not the planned `AlertDialog`         |
| 10. Mobile export        | 4 / 4   | — (Inbox now exports too)                            |
| 11. Audit follow-ups     | 0 / 7   | phase F not started                                  |

## High — fix before calling phase D/E done

### 1. Two mobile add buttons on project routes

`components/app/shell.tsx:240` renders `MobileAddTaskButton`, and
`components/views/project-view.tsx:176` renders a second one. Both are `fixed` at the
same position (`components/app/mobile-dock.tsx:61`), so they overlap exactly.

Worse, the shell copy is the wrong one:

```tsx
onExport={pathname.startsWith("/projects/") ? () => {} : undefined}
```

On a project page the shell button shows an Export item that does nothing, while the view
button underneath is the working one. Which one receives the tap depends on stacking
order.

Blocks: §4 "Add and `⋯` do not overlap … each other"; §10 "Export opens the dialog".

Fix: render the floating control in **one** place. Keep it in the shell and let a view
register `onExport` through the dialogs context planned in §3, or remove the shell copy
on project routes and keep the view copy. Do not keep both.

### 2. Inbox has no Export action

`pathname.startsWith("/projects/")` is false on `/inbox`, and `inbox-view.tsx` renders no
`MobileAddTaskButton`/export menu. §10 requires "on a project and on Inbox, Export opens
the dialog". Inbox is the default project, so it must export like any project.

Blocks: §10 second box; whole-plan behaviour "including Export on a project".

### 3. Unmatched URLs bypass the custom 404

Only `app/(app)/not-found.tsx` exists. Per the installed Next 16 docs
(`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md`),
"the root `app/not-found.js` … handle[s] any unmatched URLs for your whole application".
`/typo` and `/projects` do not match the `(app)` group, so they get the default Next page.

Verified with `next start`:

```
/typo     -> 404, "Go to Today" matches: 0
/projects -> 404, "Go to Today" matches: 0
```

`/projects/<unknown-id>` is fine: it throws `notFound()` inside `(app)`, so the custom
page renders in the shell.

Blocks: §7 "404 page has a link to `/today` and keeps the app shell chrome".

Fix: add `app/not-found.tsx` with the same content (no shell chrome, since it cannot
render the authed layout). If shell chrome is mandatory for every 404, add an `(app)`
catch-all that calls `notFound()` instead, or enable `experimental.globalNotFound`.

### 4. The barrel exposes nine new public symbols

`lib/tasks/index.ts` uses `export *` from every module. Comparing exported names with
`git show HEAD:lib/tasks.ts`:

```
added: LEGACY_DEFAULT_COLUMNS, STORAGE_KEY, TEST_STORAGE_KEY,
       commit, enqueueWrite, notify, pad, seed, useSyncExternalStore
removed: none
```

The plan's DoD says the public export list must be identical. Additive exports do not
break callers, but they freeze internals (`commit`, `notify`, `enqueueWrite`, `seed`,
storage keys) as public API.

`lib/tasks/model.ts:1,61` is also odd: it imports React only to re-export
`useSyncExternalStore` as a type. Model should be framework-free.

Blocks: §5 second box; whole-plan Code "Public exports of `@/lib/tasks` are unchanged".

Fix:

- Delete the React import and `export type { useSyncExternalStore }` from `model.ts`.
- Make `index.ts` an explicit list of the 52 original public names instead of `export *`.
  This also resolves the internal contradiction in the plan (`index.ts — export *` vs
  "identical export list"); update the plan wording.
- Keep `commit`/`getProjects` exported from `store.ts` for `mutations.ts`, but do not
  re-export them from the barrel.
- Drop the redundant `export type { BoardColumn, Priority, Project, Task }` in
  `store.ts:9`.

### 5. ESLint warning

`components/app/shell.tsx:88` — `'onSelect' is defined but never used`. The sidebar item
now navigates with its own `router.push`, while the caller still passes
`onSelect={() => {}}` (`shell.tsx:216`). Remove the prop from the component and the call
site.

Blocks: whole-plan Code "eslint exits 0 with no warnings". (The box was un-ticked.)

### 6. Routing is still inferred from `pathname` in the shell

`components/app/shell.tsx:141-143` still has:

```ts
const projectId = pathname.startsWith("/projects/") ? … : null
const isInbox = pathname === "/inbox"
const showToday = pathname === "/today" || (!projectId && !isInbox)
```

and uses it for more than nav highlighting:

- `:232` header `<h1>`
- `:236` `AddTaskDialog` default project
- `:239` mobile dock active state
- `:240` mobile export availability

`showToday` still falls back to true for any unknown path.

Blocks: §2 first box; §6 last box; whole-plan Structure/Cleanup.

### 7. Keyboard shortcuts are still gone

`q`, `p`, global `Escape`-to-blur and `j`/`k` in the task dialog do not exist anywhere.
The only `Escape` handler is local to the add-project input (`shell.tsx:220`).

Blocks: §3 "`q` opens the add dialog, `p` opens the add-project form, `Escape` blurs a
focused input, and j/k still walks tasks".

### 8. `beforeunload` only protects Today

`components/views/today-view.tsx:75` is the only `beforeunload` listener. A pending write
on project or Inbox can be lost by closing the tab. The old `task-app.tsx` had this once,
globally.

Regression, not a new DoD box, but it belongs to §3 "behaviour is identical".

### 9. Two `<h1>` per page

Shell header `shell.tsx:232` plus `today-view.tsx:99`, `inbox-view.tsx:106`,
`project-view.tsx:146`. Screen readers announce two page titles.

Regression, §3 "moving a file does not change rendered markup".

### 10. Store bootstrap and realtime run twice

`shell.tsx:150-153` reloads, and every view reloads again
(`today-view.tsx:56,62`, `inbox-view.tsx:54,62`, `project-view.tsx:93,101`).
The realtime subscription is also per view (`today:66`, `inbox:70`, `project:109`), so
every navigation tears it down and resubscribes.

Same regression as §3 phase B: the shell was supposed to own cloud bootstrap, realtime,
sync toasts and `beforeunload`.

## Medium

### 11. Project delete uses `Dialog`, not `AlertDialog`

§9 says "using the installed `AlertDialog`". The confirm is a `Dialog`
(`shell.tsx:238`). It works, but it deviates from the plan and from the row-delete
pattern.

Also:

- The confirm opens **on top of** the still-open edit-project dialog, so two modals are
  active at once. Close the edit dialog first, or replace its content inline.
- `deleteTarget` is not cleared on Cancel (`shell.tsx:238`), only on confirm.
- `confirmDeleteProject` always calls `setEditProjectOpen(false)` even when the delete
  started from the sidebar (`shell.tsx:188`), coupling unrelated state.

### 12. `aria-current` values disagree

Project items use `aria-current="true"` (`shell.tsx:100`); Today/Inbox use `"page"`
(`:209-210`). Pick `"page"` everywhere.

### 13. `error.tsx` is untested and only covers `(app)` children

`app/(app)/error.tsx` handles child segments. If `(app)/layout.tsx` itself throws
(e.g. `getViewer`), there is no app-level fallback. Low priority, but §7's first box
("throwing shows the app's error page") was not exercised; it is un-ticked.

### 14. `confirmDeleteProject` deletes by stale target

It reads `deleteTarget` then clears it. If the project list changes while the dialog is
open (realtime), the id is still valid but the name in the dialog may be stale. Minor.

## Low

### 15. Tests were not extended

The split relies on the existing 31 tests. Nothing covers the new module boundaries, the
not-found path, the delete confirm or the mobile export. §11.1/§11.2 still need tests.

### 16. Plan wording conflict

`PLAN.md` §5 says `index.ts — export *`, while its own DoD requires an identical public
export list. Those cannot both hold once `store.ts` exports `commit` etc. for
`mutations.ts`. Update §5 to "explicit named re-exports".

## Not started (expected, but do not lose)

- §8 `Link` navigation: sidebar, project items and mobile dock are still
  `button + router.push`.
- §11.1 `duplicateTask` still appends the copy to the project root
  (`lib/tasks/mutations.ts:182-202`), so duplicating a subtask still loses its parent.
- §11.2 `reorderProjects` still calls `commit` (`lib/tasks/mutations.ts:229-235`) and
  rewrites full snapshots; no RPC/migration.

## Suggested fix order

1. One mobile add button, with Export on project **and** Inbox.
2. Add `app/not-found.tsx`, verify `/typo` and `/projects` show "Go to Today".
3. Trim the barrel exports; remove the React re-export from `model.ts`.
4. Remove the dead `onSelect` prop (clears the lint warning).
5. Finish the shell move: remove `pathname` inference, restore `q`/`p`/`Escape`/`j`/`k`,
   one `beforeunload`, one store bootstrap/realtime, one `<h1>` source.
6. Convert nav to `Link`; use `AlertDialog` for project delete.
7. Start §11 (subtask duplicate, reorder RPC).

## What is good

- Phase C routes are real: `/today`, `/inbox`, `/projects/[projectId]` are pages, and the
  build output confirms code splitting.
- `lib/tasks` dependency direction holds: `domain` imports only `model`; `store` owns all
  mutable state; nothing imports `lib/tasks.ts` by path.
- `window.confirm` is gone; the delete confirm names the project and protects the default
  project.
- No dependencies added, no `any`/`@ts-ignore`/`console.log`, no diff under
  `components/ui` or `components/reui`.
- Tests pass untouched.
