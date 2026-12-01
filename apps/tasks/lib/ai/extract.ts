import type { Priority } from "../tasks/model"
import { mockExtract } from "./mock"
import { buildSystemPrompt, buildUserPrompt, projectAliases, type AliasProject } from "./prompt"
import {
  BrainDumpResponseSchema,
  type BrainDumpRequest,
  type BrainDumpResponse,
  type DraftItem,
  type Operation,
} from "./schema"

// Model-facing shape: flat fields plus anyOf-nullable types keep structured
// output compatible across OpenAI-compatible providers (Gemini, Groq, OpenRouter, ...).
const string = { type: "string" }
const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] })
const stringOrNull = nullable(string)
const enumOrNull = (values: string[]) => nullable({ type: "string", enum: values })

const destinationTypes = ["existing", "new_project", "inbox"]

const wireItem = {
  type: "object",
  additionalProperties: false,
  properties: {
    draft_id: string,
    title: string,
    description: stringOrNull,
    destination_type: { type: "string", enum: destinationTypes },
    project_alias: stringOrNull,
    new_project_name: stringOrNull,
    due_date: stringOrNull,
    priority: nullable({ type: "integer", minimum: 1, maximum: 4 }),
    confidence: { type: "number", minimum: 0, maximum: 1 },
    original_text: string,
  },
  required: [
    "draft_id",
    "title",
    "description",
    "destination_type",
    "project_alias",
    "new_project_name",
    "due_date",
    "priority",
    "confidence",
    "original_text",
  ],
}

// Follow-up field patches: every field is nullable and optional, but strict
// structured output still needs each key listed in `required`.
const wireFields = {
  type: "object",
  additionalProperties: false,
  properties: {
    draft_id: stringOrNull,
    title: stringOrNull,
    description: stringOrNull,
    destination_type: enumOrNull(destinationTypes),
    project_alias: stringOrNull,
    new_project_name: stringOrNull,
    due_date: stringOrNull,
    priority: nullable({ type: "integer", minimum: 1, maximum: 4 }),
    confidence: nullable({ type: "number", minimum: 0, maximum: 1 }),
    original_text: stringOrNull,
  },
  required: [
    "draft_id",
    "title",
    "description",
    "destination_type",
    "project_alias",
    "new_project_name",
    "due_date",
    "priority",
    "confidence",
    "original_text",
  ],
}

const wireOperation = {
  type: "object",
  additionalProperties: false,
  properties: {
    op: { type: "string", enum: ["add_item", "update_item", "remove_item"] },
    draft_id: stringOrNull,
    item: nullable(wireItem),
    fields: nullable(wireFields),
  },
  required: ["op", "draft_id", "item", "fields"],
}

const responseSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    mode: { type: "string", enum: ["draft", "followup"] },
    items: { type: "array", items: wireItem },
    operations: { type: "array", items: wireOperation },
  },
  required: ["mode", "items", "operations"],
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function normalizeItem(raw: unknown, aliases: AliasProject[]): DraftItem | null {
  if (!raw || typeof raw !== "object") return null
  const item = raw as Record<string, unknown>
  const title = asText(item.title).trim()
  const draftId = asText(item.draft_id).trim()
  if (!title || !draftId) return null

  const alias = aliases.find((project) => project.alias === asText(item.project_alias))
  const newName = asText(item.new_project_name).trim()
  const destination =
    item.destination_type === "existing" && alias
      ? { type: "existing" as const, project_id: alias.id }
      : item.destination_type === "new_project" && newName
        ? { type: "new_project" as const, name: newName }
        : { type: "inbox" as const }

  const priority = [1, 2, 3, 4].includes(item.priority as number) ? (item.priority as Priority) : 4
  const due = asText(item.due_date)
  const confidence =
    typeof item.confidence === "number" ? Math.min(1, Math.max(0, item.confidence)) : 0.5
  return {
    draft_id: draftId,
    title,
    description: asText(item.description),
    destination,
    due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : "",
    priority,
    confidence,
    original_text: asText(item.original_text),
  }
}

function normalizeResponse(raw: unknown, aliases: AliasProject[]): BrainDumpResponse {
  if (!raw || typeof raw !== "object") throw new Error("The AI returned an unexpected response.")
  const data = raw as Record<string, unknown>
  if (data.mode === "draft") {
    const items = Array.isArray(data.items)
      ? data.items
          .map((item) => normalizeItem(item, aliases))
          .filter((item): item is DraftItem => Boolean(item))
      : []
    return { mode: "draft", items }
  }
  if (data.mode === "followup") {
    const operations: Operation[] = []
    if (Array.isArray(data.operations)) {
      for (const rawOp of data.operations) {
        if (!rawOp || typeof rawOp !== "object") continue
        const op = rawOp as Record<string, unknown>
        const draftId = asText(op.draft_id)
        if (op.op === "add_item") {
          const item = normalizeItem(op.item, aliases)
          if (item) operations.push({ op: "add_item", item })
        } else if (op.op === "update_item" && draftId) {
          const rawFields =
            op.fields && typeof op.fields === "object" ? (op.fields as Record<string, unknown>) : {}
          const fields: Record<string, unknown> = {}
          if (typeof rawFields.title === "string" && rawFields.title.trim())
            fields.title = rawFields.title.trim()
          if (typeof rawFields.description === "string") fields.description = rawFields.description
          if (typeof rawFields.priority === "number" && [1, 2, 3, 4].includes(rawFields.priority)) {
            fields.priority = rawFields.priority as Priority
          }
          if (rawFields.destination_type) {
            const fake = normalizeItem(
              {
                ...rawFields,
                draft_id: draftId,
                title: asText(rawFields.title) || "x",
                original_text: "",
              },
              aliases,
            )
            if (fake) fields.destination = fake.destination
          }
          const due = asText(rawFields.due_date)
          if (due === "" || /^\d{4}-\d{2}-\d{2}$/.test(due)) fields.due_date = due
          if (typeof rawFields.confidence === "number")
            fields.confidence = Math.min(1, Math.max(0, rawFields.confidence))
          if (Object.keys(fields).length > 0)
            operations.push({ op: "update_item", draft_id: draftId, fields })
        } else if (op.op === "remove_item" && draftId) {
          operations.push({ op: "remove_item", draft_id: draftId })
        }
      }
    }
    return { mode: "followup", operations }
  }
  throw new Error("The AI returned an unexpected response.")
}

async function requestCompletion(body: Record<string, unknown>, model?: string): Promise<unknown> {
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "")
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.AI_API_KEY}`,
    },
    body: JSON.stringify({ ...body, model: model ?? (process.env.AI_MODEL || "gpt-4o-mini") }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(
      response.status === 401 || response.status === 403
        ? "The AI provider rejected the API key."
        : `The AI provider returned ${response.status}.${detail ? ` ${detail.slice(0, 200)}` : ""}`,
    )
  }
  const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] }
  const content = data.choices?.[0]?.message?.content
  if (typeof content !== "string") throw new Error("The AI provider returned no draft.")
  try {
    return JSON.parse(
      content
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim(),
    )
  } catch {
    throw new Error("The AI provider returned invalid JSON.")
  }
}

/** Extraction only: no database access, no writes, no client-supplied ids trusted. */
export async function extractDraft(payload: BrainDumpRequest): Promise<BrainDumpResponse> {
  if (!process.env.AI_API_KEY) return mockExtract(payload)

  const models = [process.env.AI_MODEL || "gpt-4o-mini", process.env.AI_FALLBACK_MODEL].filter(
    (model, index, all) => Boolean(model) && all.indexOf(model) === index,
  )
  let lastError: unknown = null
  for (let attempt = 0; attempt < models.length; attempt += 1) {
    const model = models[attempt]
    if (!model) break
    try {
      const result = await extractWithModel(payload, model)
      return result
    } catch (error) {
      lastError = error
      // A provider-side failure (e.g. 503) is worth one retry on the fallback model.
      if (attempt < models.length - 1) continue
      break
    }
  }
  throw lastError instanceof Error ? lastError : new Error("The AI request failed.")
}

async function extractWithModel(
  payload: BrainDumpRequest,
  model: string,
): Promise<BrainDumpResponse> {
  const aliases = projectAliases(payload.projects)
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    { role: "user", content: buildUserPrompt(payload, aliases) },
  ]
  const common = {
    model,
    messages,
    temperature: 0.2,
  }
  let raw: unknown
  try {
    raw = await requestCompletion({
      ...common,
      response_format: {
        type: "json_schema",
        json_schema: { name: "brain_dump", strict: true, schema: responseSchema },
      },
    })
  } catch (error) {
    // Some compatible endpoints accept the API but not our structured-output schema.
    if (!(error instanceof Error) || !/response_format|json_schema|schema/i.test(error.message))
      throw error
    raw = await requestCompletion({ ...common, response_format: { type: "json_object" } })
  }

  const normalized = normalizeResponse(raw, aliases)
  const validated = BrainDumpResponseSchema.safeParse(normalized)
  if (!validated.success) throw new Error("The AI returned an invalid draft. Please try again.")
  return validated.data
}
