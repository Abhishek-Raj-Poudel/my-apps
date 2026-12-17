<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:reui-agent-rules -->

## ReUI design rules (every UI edit, follow-ups included)

This project uses an existing design system: ReUI on shadcn/ui. Keep its look. Generic frontend advice (vary fonts or themes, gradients, page-load or staggered reveals, "2-3 intentional motions", Framer Motion) does not apply here, and other design skills lose where they disagree.

1. Use installed components first (`components/ui`, `components/reui`): tables `data-grid`, filtering `filters`, boards `kanban`, modals `Dialog` or `AlertDialog`, toasts `sonner`. Never set height, radius, padding, shadow or motion on them; use `size`, `variant`, `spacing`.
2. Color: semantic tokens. State: `<Badge variant="success-light">` from `@/components/reui/badge` at default size, or Alert variants. Raw palette only for categorical identity, with its `dark:` pair.
3. Spacing: `gap-*` on the parent: `gap-1` to `gap-2` in a row, `gap-3` to `gap-4` between groups, `gap-6` to `gap-8` between sections. Type: `text-sm` body, `text-xs` meta, nothing smaller; never resize FrameTitle or CardTitle.
4. Motion: installed parts already animate; never retime them. Yours: hover `transition-colors`; reveal `duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`; transform and opacity only; never `transition-all`, bounce, or a stagger on table rows or lists of 20+; at most 1 entrance per view; `MotionConfig reducedMotion="user"` plus `motion-reduce:`.
5. Every data region: empty state with an action, `Skeleton` loading, inline error with Retry.
6. Before UI code, write the plan from `.agents/skills/reui/SKILL.md` in your reply. Before you finish, run its self-check on the files you changed and fix every hit (2 rounds at most). Full rules: `.agents/skills/reui/SKILL.md`. If that folder is missing, call the `reui` MCP tool `get_agent_skill`.

Managed by the ReUI installer. Edits between the markers are replaced on the next run.
<!-- END:reui-agent-rules -->

## Mandatory Reading Before Working

Before modifying code in `apps/tasks`, read these files in order:

1. [PROJECT.md](./doc/PROJECT.md) — product scope and stack.
2. [ARCHITECTURE.md](./doc/ARCHITECTURE.md) — store, Supabase sync, and route structure.
3. [DECISIONS.md](./doc/DECISIONS.md) — key constraints (snapshot RPC, `YYYY-MM-DD` dates, shared `@repo/tokens`).
4. [TASKS.md](./doc/TASKS.md) — known debt and current state.

## Project Conventions & Architectural Constraints

- **Use `@/lib/tasks` barrel:** Import store, mutations, and domain helpers from `@/lib/tasks`, not deep internal files.
- **Keep `domain.ts` pure:** `lib/tasks/domain.ts` must not import `store.ts` or `mutations.ts`.
- **Keep dates local `YYYY-MM-DD`:** Never convert `start` or `due` through UTC timestamps.
- **Respect shared packages:** `packages/tokens/tokens.css` and `packages/ui/src` are shared with `apps/habits`. Test both apps if you change them.
- **Single sync owner:** `AppShell` (`components/app/shell.tsx`) owns initial Supabase loading, cache hydration, and the Realtime subscription. Do not add duplicate `subscribeToProjectChanges` or forced reloads in route views.
- **No unnecessary dependencies:** Prefer existing utilities (`date-fns`, `chrono-node`, `zod`, `@dnd-kit/*`, `components/ui`, `components/reui`) before adding new packages.
- **No unapproved architectural changes:** Do not replace the client store, change the `save_project_snapshot` contract, or introduce multi-user/team models unless explicitly asked.

## Testing & Verification Expectations

Run these in `apps/tasks` after code changes:

- `./node_modules/.bin/vitest run` (or `pnpm test`) — all unit tests must pass.
- `./node_modules/.bin/tsc --noEmit` — zero TypeScript errors.
- `./node_modules/.bin/eslint app components lib hooks` — zero lint errors.
- `./node_modules/.bin/next build` — verify production build for Next.js App Router/PWA changes.

## Documentation & Communication Expectations

- **Keep docs in sync:** Whenever you change features, data flow, migrations, env vars, or architecture, update `doc/PROJECT.md`, `doc/REQUIREMENTS.md`, `doc/ARCHITECTURE.md`, `doc/DECISIONS.md`, `doc/TASKS.md`, and `doc/CHANGELOG.md` in the same change.
- **Explain changes in plain English:** When you finish significant changes, explain *what* changed, *how* it works, and *why* in simple, jargon-free language so the project owner keeps full understanding of the codebase.

## Reviews end with a commit suggestion

Every review, audit or final-check reply ends with a commit plan:

1. **Split** — one commit per logical change, naming the files in each. Keep code and
   docs separate unless the docs are the change.
2. **Messages** — Conventional Commits, subject ≤ 72 chars; body only when the why is
   not obvious.
3. **Exclusions** — anything to leave out: blocked, unverified, or still-open work, and
   why.

Never commit on the user's behalf unless they ask. When the tree is already committed,
say so and suggest the split for the next change instead.
