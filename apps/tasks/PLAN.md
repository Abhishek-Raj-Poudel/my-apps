# Plan — Brain dump review polish (2026-11-18)

This file replaces the earlier Brain dump build plan (that work is committed in git
history). Scope: three follow-ups to the shipped feature, in this order:

1. **Move items** between destination groups in the review list.
2. **WYSIWYG markdown editor** replacing the dump textarea (sends markdown to the AI).
3. **Scrollable dialog** when there are many draft items.

The AI extraction contract stays the same: the API receives a markdown/plain-text
string and returns the same zod-validated draft. No schema or DB changes.

## Decisions

1. **Group membership stays derived.** `buildPreviewGroups()` remains the single
   source of truth; moving an item = changing its `destination`, which flows through
   the existing `onItemChange` path. No separate item→group state.
2. **Two ways to move**: native HTML5 drag between group sections (requested) plus
   an extended destination dropdown (keyboard/touch fallback — HTML5 DnD does not
   work on touch). No new DnD dependency.
3. **Editor override**: the earlier "no new UI libraries" rule is deliberately
   lifted for this feature — the user wants WYSIWYG. Use **Tiptap 3** (headless,
   existing tokens, React 19 compatible) with a markdown serializer; output sent to
   the AI is always markdown. No preview pane (decided: the review list is enough).
4. **No edits to `components/ui/` or `components/reui/`.** The scroll fix is a
   className override on the Brain dump's own `DialogContent`.
5. Motion/layout obey the ReUI rules: `gap-*` spacing, `transition-colors` hover
   only, no entrance animations or restyling of installed components.

## Item 1 — Move draft items between destination groups

### Problem

- `task-preview-item.tsx` uses `TaskProjectPicker`, which lists only real projects
  from `useProjects()`. Proposed new projects aren't in `projects`, so an Inbox item
  cannot be moved into one.
- For `destination.type === "new_project"` the picker falls back to the Inbox id,
  so rows grouped under a proposed project misleadingly display `Inbox ⌄`.
- No drag exists: nothing changes `destination` except the limited picker.

### Files / changes

| File | Change |
| --- | --- |
| `components/ai/task-preview-item.tsx` | Replace `TaskProjectPicker` with a same-styled `DropdownMenu`: Inbox, existing projects, separator, proposed new names ("New:" prefix); correct label for `new_project`. Add grip handle; row draggable while handle pressed; `dragstart` carries `draft_id`. |
| `components/ai/task-preview.tsx` | Pass proposed names down; group `<section>`s become drop targets (`onDragOver`/`onDrop`, ring highlight) calling new `onMoveToGroup(draftId, groupKey)`. |
| `components/ai/brain-dump-dialog.tsx` | Implement `moveToGroup`: `inbox` → `{type:"inbox"}`, `project:<id>` → `{type:"existing", project_id}`, `new:<name>` → `{type:"new_project", name}`; drop on own group = no-op. |
| new test file for `buildPreviewGroups` | Unit tests for derivation after destination moves. |

## Item 2 — WYSIWYG markdown editor

### Files / changes

| File | Change |
| --- | --- |
| `components/ai/brain-dump-editor.tsx` (new) | Tiptap wrapper: toolbar of existing ghost `Button`s (heading, bullet list, checkbox list, bold, italic, undo/redo), placeholder via extension, emits markdown via `onChange(markdown)` on every update. Scoped token-based styles for headings/lists/checkboxes inside `.ProseMirror`. `next/dynamic`-imported in the dialog so Tiptap isn't in the main bundle. |
| `components/ai/brain-dump-dialog.tsx` | Swap `<textarea>` for the editor; `text` stays a markdown string so `request()`, the 8,000-char cap and "Use example" (now a small markdown doc with `## Project` + bullets) barely change. Follow-up input stays a plain `Input`. Empty check becomes "no meaningful markdown content". |
| `lib/ai/prompt.ts` | ~5 lines: input may be markdown; `##` headings = likely project groupings, `- [ ]`/`-` bullets = likely items. |
| `package.json` | `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`, placeholder + task-list extensions, markdown serializer — exact set verified at install against React 19 / Next 16. |
| `PLAN.md` | This decision-4 override is now recorded. |

**Risk**: Tiptap-3 compatibility of the markdown serializer is the one uncertain
piece — verify at install time; fallback is the official Tiptap markdown extension
or a pinned Tiptap-2 pair. The component API (`onChange(markdown)`) is unaffected.

## Item 3 — Scrollable dialog with many items

### Problem

`components/ui/dialog.tsx:57` defines `DialogContent` with `fixed top-1/2 left-1/2
-translate-y-1/2 grid ... p-6` and **no max-height or overflow**. The Brain dump
review list grows with every item, so with ~10+ tasks the popup extends beyond the
viewport with no way to scroll to the bottom ("Add all" becomes unreachable).

### Fix (local to the Brain dump dialog)

- On that dialog's `DialogContent`: `max-h-[calc(100dvh-2rem)] overflow-hidden`
  (keep `sm:max-w-3xl`). Centering stays correct because of the existing
  `-translate-y-1/2`.
- Make it a flex column (`flex flex-col`) so `DialogHeader` is `shrink-0` and the
  body wrapper below it is `min-h-0 flex-1 overflow-y-auto overscroll-contain` —
  only the body scrolls; header/footer controls stay visible.
- Keep the "Add all" / follow-up controls at the bottom of that scroll region;
  optionally `sticky bottom-0 bg-popover` on the Add all row if a long list hides it.
- Verify `cn` merges the `grid`→`flex` override (or use a single scroll container
  on `DialogContent` if it doesn't) — confirm in the browser, not just by typecheck.
- This is a Brain-dump-local override: other dialogs in the app are out of scope.

## Steps

1. Item 1 (move items) — tsc/eslint/tests/build + ReUI C1–C4 + browser drag check.
2. Item 2 (editor) — install deps, component + dialog + prompt, tests, browser check
   that the request payload is valid markdown and extraction still works.
3. Item 3 (scroll) — local dialog overrides, browser check at 10+ and 30+ items on
   desktop and mobile viewport.
4. Final: full tsc, eslint, vitest, build, Prettier; mobile overflow re-check;
   commit split below.

## Acceptance tests

### Move items
1. Inbox item dragged onto a proposed group appears there; picker shows `New: <name>`.
2. Proposed-group item dragged onto Inbox or an existing project group follows.
3. Dropdown lists Inbox, every existing project and every proposed group.
4. Dropping on own group is a no-op; titles remain editable (handle initiates drag).
5. Reject group / rename group / "Add all" routing still work; no writes before approval.

### Editor
6. Bold/bullet/checkbox edits serialize to correct markdown in the request payload.
7. Example with `## Project` heading + bullets proposes a matching group.
8. Undo/redo + Cmd/Ctrl+B/I work; 8,000-char cap still enforced on send.
9. Mock extraction results unchanged vs the textarea version; follow-up flow intact.

### Scroll
10. With 10+ (and 30+) items the dialog fits the viewport; the body scrolls and
    "Add all" is reachable on desktop and mobile.
11. No horizontal overflow on mobile; header/close button remain usable.

## Out of scope

- AI extraction/prompt changes beyond the small markdown-hint in `lib/ai/prompt.ts`;
  schema, API route and approval mapping are untouched.
- Preview pane for the editor, image uploads, markdown-file paste detection (use the
  existing CSV/Markdown import dialog for that), collaboration features.
- Persisting drag order (groups are derived from destinations), touch-drag support
  (the dropdown is the mobile path).
- Scroll fixes for other dialogs in the app.

## Commit split (when implemented)

- `fix(ai): allow moving draft items between destination groups`
- `feat(ai): use a Tiptap markdown editor for brain dump input`
- `fix(ai): keep brain dump dialog scrollable with many items`
- `docs: plan brain dump review polish`

Never commit on the user's behalf unless asked.
