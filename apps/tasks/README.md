# Todo app

Next.js (App Router) task app with Supabase auth/storage.

## Scripts

- `pnpm dev` — run dev server
- `pnpm test` — run unit tests (Vitest)
- `pnpm build` — production build
- `npx tsc --noEmit` — typecheck
- `npx eslint app components lib hooks` — lint
- `pnpm format` — format all files with Prettier (config: `.prettierrc.json`)
- `pnpm format:check` — check formatting without writing

Prettier ignores installed components (`components/ui`, `components/reui`) and generated
files. The existing codebase has not been reformatted yet.

## Routes

- `/today`, `/inbox`, `/projects/[projectId]`
- Auth is handled in `app/(app)/layout.tsx`; unauthenticated users are redirected to `/`.

## Brain dump (AI)

Set these in `.env.local` (server-only — never prefix them with `NEXT_PUBLIC_`):

- `AI_API_KEY` — key for an OpenAI-compatible chat-completions endpoint.
- `AI_BASE_URL` — endpoint base, e.g. `https://api.openai.com/v1` (default) or
  `https://generativelanguage.googleapis.com/v1beta/openai` for Gemini.
- `AI_MODEL` — model id, e.g. `gpt-4o-mini` (default), `gemini-4-hydrogen` or
  `gemini-3.5-flash-lite` (both free-tier on Gemini).

With no key in development/test mode, the API uses a deterministic local draft helper so the
flow can be tried without any provider. The AI only proposes: approval writes tasks through
the existing client store; the API route never writes to the database.
