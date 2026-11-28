# Architecture

Monorepo: Turborepo + pnpm + Next.js 16 App Router + React 19 + Tailwind v4.

Root: `/home/abhi/Projects/todo/my-apps` (single git repo — nested `apps/tasks/.git` removed).

## Layout

```
apps/
  tasks/     → @apps/tasks     (main app, Next.js 16, Supabase, AI brain dump, Tiptap)
  habits/    → @apps/habits    (Next.js 16, Tailwind v4, Zustand persist → localStorage)
packages/
  ui/        → @repo/ui         (shared shadcn-style primitives: button, card, code)
  eslint-config → @repo/eslint-config
  typescript-config → @repo/typescript-config
```

Removed: `apps/web`, `apps/docs` (stock create-next-app boilerplate).

## Turbo

- `turbo.json` tasks: `build` (dependsOn `^build`, inputs `$TURBO_DEFAULT$` + `.env*`, outputs `.next/**`), `lint` (dependsOn `^lint`), `check-types` (dependsOn `^check-types`), `test` (dependsOn `^test`), `dev` (cache: false, persistent).
- Root scripts: `pnpm build` / `dev` / `lint` / `check-types` / `format` / `test` all via `turbo run`.
- Build graph now covers: `@apps/tasks`, `@apps/habits`, `@repo/ui`, `@repo/eslint-config`, `@repo/typescript-config`.

## Apps

### `@apps/tasks` (`apps/tasks`)
- Todoist-like task manager: boards/lists/projects, task board/gantt, CSV import/export, AI brain dump (`app/api/ai/brain-dump`), Supabase auth/storage.
- Key dirs: `app/` (api, `(app)`, auth, routes), `components/` (ai, app, reui, ui, views), `hooks/`, `lib/` (ai, supabase, tasks, export/import/parse, viewer, utils), `supabase/`, tests via vitest (`lib/*.test.ts`).
- Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.

### `@apps/habits` (`apps/habits`)
- "No Zero Days" habit tracker. **Frontend only for now** — backend (real persistence/server) later.
- Current state: scaffolded Next app (`app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `lib/habits-store.ts`, design tokens in globals).
- State: Zustand store (`lib/habits-store.ts`) with `persist` → `localStorage` key `nzd-habits-v1`.
- Design: ported from `No Zero Days.html`; tokens `--nzd-*` in `app/globals.css` (+ dark via `prefers-color-scheme`).
- Logic: `habitDays`, `levelOf`, `chainOf`, `addReps` (spread-to-earlier-days-under-min).

## Shared UI direction

- `@repo/ui` (`packages/ui`) holds shared primitives (`button`, `card`, `code`) + `generate:component` via `turbo gen react-component`.
- `tasks` currently uses local `components/ui` (shadcn/ReUI vendored) — migration to `@repo/ui` for reuse by `habits` is the intended end state.

## Commands

- `pnpm install` — workspace install
- `pnpm dev` — turbo dev (both apps)
- `pnpm build` — turbo build (tasks + habits + packages)
- `pnpm lint` / `pnpm check-types` / `pnpm test` — turbo tasks

## Conventions

- Scoped names: `@apps/<app>`, `@repo/<pkg>`.
- Path alias: `@/*` → app root.
- React 19, Next 16 App Router, Tailwind v4, shadcn/ReUI design system.
- TypeScript strict; `noUncheckedIndexedAccess`.
