# Feature plan — next three items (2026-11-17)

Source: the three `feature`-labelled items in the task list supplied on 2026-11-17.
This is a **plan only** — no implementation has started. It lives in `FEATURE_PLAN.md`
so the existing `PLAN.md` (routing/maintainability refactor record) stays untouched.

Scope: the client-side store stays client-side (offline queue, realtime, local test
mode). No server-side data rewrite. No changes to `components/ui/` or
`components/reui/`. Use installed components as shipped.

Sizes: **S** < half a day, **M** ~1 day, **L** >1 day.

| # | Feature | Priority | Size | Blocked by |
|---|---|---|---|---|
| 1 | Sort by priority and label | Medium | M | — |
| 2 | Archive / final export a project | Medium | M–L | DB credentials for the archive migration |
| 3 | Free AI chat that adds tasks | Low | L | Provider/key decision, privacy consent |

Suggested order: 1 → 2 → 3. Each phase is one commit and must leave `tsc`, `eslint`,
`pnpm test` and `pnpm build` green.

---

## 1. Sort by priority and label

**Today:** `lib/tasks/domain.ts` sorts the task list with `sortTaskTree` → `compareTasks`
(due date, then priority, then title). The Gantt has its own tier sorter in
`components/task-gantt.tsx`. There is no user-facing sort control and no label sort.

**Change:**

- Add a sort control to the project toolbar (installed `DropdownMenu`/`Select`, per
  `components.json` style). Options: **Due** (current behaviour), **Priority**, **Label**.
- Sort **siblings only**, recursively, so subtasks stay under their parent and the
  new accordion/indent rendering is unchanged.
- Priority: `1 → 4` (High → None); stable tie-break by due date then title.
- Label: sort by the first label alphabetically; tasks without a label go last;
  stable tie-break by priority then title.
- Keep the choice per project in local state (localStorage key such as
  `tasks.sort.<projectId>`); do not write it into the task snapshot.
- Make the control visible on desktop; on mobile put it in the floating `⋯` menu
  alongside Import/Export (same pattern as the mobile Import fix).
- Decide explicitly: manual drag-reorder wins only in **Due** (manual) mode; picking
  Priority or Label replaces the manual order and shows that in the menu.

**Definition of Done**

- [ ] Selecting Priority reorders sibling tasks by priority and survives reload.
- [ ] Selecting Label groups labelled tasks alphabetically, unlabelled last.
- [ ] Subtasks keep their parent and depth; the collapse toggle still works.
- [ ] Today and Gantt keep their current ordering unless the user asks otherwise.
- [ ] The control is reachable at 390 px.
- [ ] `pnpm test` covers the two new comparators; `tsc`, `eslint`, `build` pass.

**Manual test:** project with mixed priorities/labels and subtasks → switch each mode →
reload → confirm order and nesting.

**Commit:** `feat(tasks): add priority and label sorting`

---

## 2. Archive / final export a project to save space

**Today:** export offers CSV/Markdown (`lib/export-tasks.ts`). Deleting a project
removes it and its tasks. There is no archive state.

**Change (two phases):**

*2a — local archive (no schema change)*

- Add `archived?: boolean` to the client `Project` model with a default of `false` in
  `normalizeProject`.
- Add an "Archive project" action to the project menu (installed `AlertDialog` for the
  destructive-style confirm) that first offers **Download final export** (CSV +
  Markdown, reusing `exportProjectCsv` / `exportProjectMarkdown`) and then marks the
  project archived.
- Archived projects are hidden from the active sidebar list and from Today's counts;
  an "Archived" section in the sidebar (collapsed by default) lists them with a
  **Restore** action.
- Export stays available while archived.

*2b — persistence (blocked)*

- Migration adding `archived boolean not null default false` to `projects`, plus any
  RLS policy changes, under `supabase/migrations/`.
- `loadProjectsFromSupabase` / `commit` map the new column; archive and restore go
  through the normal revision/queue path so a second device sees the change.
- **Blocked:** no Supabase CLI / DB credentials in this environment. If still
  unavailable when 2a ships, mark 2b `Deferred: no DB credentials, <date>` and move
  it to the backlog; 2a must not pretend the archive is cloud-persisted.

**Definition of Done**

- [ ] Final export downloads both formats before archiving is confirmed.
- [ ] Archived project disappears from Today and active sidebar, and survives reload.
- [ ] Restore returns it with all tasks, labels, columns and order intact.
- [ ] Row/task delete confirms are unchanged.
- [ ] `tsc`, `eslint`, `pnpm test`, `pnpm build` pass; migration applied or explicitly deferred.

**Commit:** `feat(projects): archive with final export` (and, once unblocked,
`feat(supabase): persist project archive state`)

---

## 3. Free AI chat that adds tasks

**Today:** quick-add uses the local deterministic parser (`lib/parse-task-input.ts`
and `parseQuick` in `lib/tasks/domain.ts`). No external calls, no keys, no chat UI.

**Change:**

- Decide the provider first. Options: (a) a free-tier hosted API with a key kept in a
  server route (never in the client bundle); (b) an on-device model (no key, but a
  large dependency and download). **Open question for the user** — do not pick one
  silently.
- Add a chat panel (installed `Dialog` + `sonner`) with a text input, a send button and
  a streaming/pending state. Keep the existing quick-add dialog intact.
- The model returns a small JSON array of task drafts (title, due, priority, labels,
  subtasks). Validate it against the `Task`/`Project` shapes before touching the store.
  Reuse `parseQuick` as a fallback when the provider is unavailable.
- Show a draft preview with **Add all / Edit / Cancel**; write through the existing
  `addTask` mutation so the offline queue and realtime behaviour are unchanged.
- Privacy: explicit one-time consent before any task text leaves the device, with a
  short notice in the dialog. Never send credentials or project ids unnecessarily.
- Rate-limit and error states: inline error + Retry, `sonner` for success; no spinner
  for the whole page.

**Definition of Done**

- [ ] A chat message adds one or more correctly typed tasks to the chosen project.
- [ ] No API key or secret appears in client code or the browser bundle.
- [ ] Consent is required before the first remote call and can be revoked.
- [ ] Provider failure falls back to the local parser with a visible notice.
- [ ] `tsc`, `eslint`, `pnpm test`, `pnpm build` pass; no dependency added without approval.

**Commit:** `feat(add-task): chat-assisted task entry` (plus a docs commit for the
provider/consent notes)

---

## Open questions / decisions needed

1. Sort: should Priority/Label replace manual drag order permanently, or be a
   view-only overlay? Plan assumes **replace until "Due (manual)" is selected again**.
2. Archive: should archived projects count toward storage/quotas, or is "save space"
   only a UI concern until the schema migration lands?
3. AI: which free provider, and is sending task text off-device acceptable? This
   decides whether item 3 is a small server route or an on-device model.

## Out of scope

- Rewriting the client store as Server Components/Server Actions.
- Changing visual design or ReUI components.
- New dependencies without explicit approval (notably for AI).
- Applying the archive migration without DB credentials.
