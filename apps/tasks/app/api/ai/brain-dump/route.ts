import { extractDraft } from "@/lib/ai/extract"
import { BrainDumpRequestSchema, type ProjectRef } from "@/lib/ai/schema"
import { createClient } from "@/lib/supabase/server"
import { getViewer } from "@/lib/viewer"

const WINDOW_MS = 60_000
const MAX_REQUESTS = 12
const hits = new Map<string, number[]>()

function rateLimited(key: string) {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= MAX_REQUESTS) {
    hits.set(key, recent)
    return true
  }
  recent.push(now)
  hits.set(key, recent)
  return false
}

export async function POST(request: Request) {
  const viewer = await getViewer()
  if (!viewer.userId) {
    return Response.json({ error: "Sign in to use Brain dump." }, { status: 401 })
  }
  if (!process.env.AI_API_KEY && !(viewer.testMode || process.env.NODE_ENV === "development")) {
    return Response.json({ error: "Brain dump is not configured yet." }, { status: 503 })
  }
  if (rateLimited(viewer.userId)) {
    return Response.json(
      { error: "Too many requests. Wait a moment and try again." },
      { status: 429 },
    )
  }

  const raw = await request.text()
  if (raw.length > 20_000) {
    return Response.json({ error: "That request is too long. Shorten your dump." }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 })
  }
  const parsed = BrainDumpRequestSchema.safeParse(body)
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 })

  // Re-verify every project against RLS before the model can reference it.
  let projects: ProjectRef[] = parsed.data.projects
  if (!viewer.testMode) {
    const supabase = await createClient()
    const { data, error } = await supabase.from("projects").select("id, name, is_default")
    if (error) return Response.json({ error: "Could not verify your projects." }, { status: 503 })
    const owned = new Map(
      (data ?? []).map((row) => [row.id as string, row.is_default ? "inbox" : "regular"] as const),
    )
    const verified: ProjectRef[] = []
    for (const project of parsed.data.projects) {
      const kind = owned.get(project.id)
      if (kind) verified.push({ id: project.id, name: project.name, kind })
    }
    for (const row of data ?? []) {
      if (row.is_default && !verified.some((project) => project.id === row.id)) {
        verified.push({ id: row.id as string, name: row.name as string, kind: "inbox" })
      }
    }
    projects = verified
  }

  try {
    const result = await extractDraft({ ...parsed.data, projects })
    return Response.json(result, {
      headers: { "x-brain-dump-provider": process.env.AI_API_KEY ? "ai" : "mock" },
    })
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "The AI request failed." },
      { status: 502 },
    )
  }
}
