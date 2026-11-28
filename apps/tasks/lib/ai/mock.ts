import { projectAliases, type AliasProject } from "./prompt"
import type { BrainDumpRequest, BrainDumpResponse, DraftItem, Operation } from "./schema"

const SOFT_IDEA = /\b(learn|someday|maybe|idea|explore|wish|sometime|one day|try out|look into)\b/i
const HIGH = /\b(high priority|urgent|asap|important)\b/i
const LOW = /\b(low priority)\b/i

function ymd(date: Date) {
  return date.toISOString().slice(0, 10)
}

function findDate(text: string, now: string): string | null {
  const base = new Date(now)
  const lower = text.toLocaleLowerCase()
  const iso = /(\d{4}-\d{2}-\d{2})/.exec(text)
  if (iso) return iso[1]
  if (/\btomorrow\b/.test(lower)) {
    base.setUTCDate(base.getUTCDate() + 1)
    return ymd(base)
  }
  if (/\bnext week\b/.test(lower)) {
    base.setUTCDate(base.getUTCDate() + 7)
    return ymd(base)
  }
  if (/\bthis weekend\b/.test(lower)) {
    const day = base.getUTCDay()
    base.setUTCDate(base.getUTCDate() + ((6 - day + 7) % 7 || 7))
    return ymd(base)
  }
  if (/\btoday\b/.test(lower)) return ymd(base)
  return null
}

function cleanTitle(line: string, alias: AliasProject | undefined, date: string | null) {
  let title = line
    .replace(/^\s*(?:[-*]|\d+[.)])\s*/, "")
    .replace(/^also\s+/i, "")
    .trim()
  if (alias) title = title.replace(new RegExp(alias.name, "i"), "").trim()
  if (date) title = title.replace(date, "").trim()
  title = title
    .replace(/^(?:on|for|about)\s+/i, "")
    .replace(/\s+(?:on|for|about|in|at|to)$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim()
  return title.replace(/[\s,;:]+$/, "") || line
}

function makeItem(
  draftId: string,
  line: string,
  aliases: AliasProject[],
  now: string,
  newProjectName: string | null,
): DraftItem {
  const alias = aliases.find(
    (project) =>
      project.kind === "regular" &&
      line.toLocaleLowerCase().includes(project.name.toLocaleLowerCase()),
  )
  const soft = SOFT_IDEA.test(line)
  const date = soft ? null : findDate(line, now)
  const priority = soft ? 4 : HIGH.test(line) ? 1 : LOW.test(line) ? 3 : 4
  const destination =
    alias && !newProjectName
      ? { type: "existing" as const, project_id: alias.id }
      : newProjectName
        ? { type: "new_project" as const, name: newProjectName }
        : { type: "inbox" as const }
  return {
    draft_id: draftId,
    title: cleanTitle(line, alias, date),
    description: "",
    destination,
    due_date: date ?? "",
    priority,
    confidence: alias ? 0.9 : soft ? 0.55 : newProjectName ? 0.7 : 0.65,
    original_text: line,
  }
}

/** Deterministic stand-in so the whole flow can be verified without an API key. */
export function mockExtract(payload: BrainDumpRequest): BrainDumpResponse {
  const aliases = projectAliases(payload.projects)
  const contextAlias = aliases.find((project) => project.id === payload.contextProjectId)

  if (payload.mode === "followup") {
    const operations: Operation[] = []
    const lower = payload.text.toLocaleLowerCase()
    const draft = payload.draft ?? []
    const match = /make (?:the )?(.+?) (?:a )?high priority/.exec(lower)
    const fragment = match?.[1]?.trim().split(/\s+/)[0] ?? ""
    const target = draft.find((item) =>
      fragment
        ? item.title.toLocaleLowerCase().includes(fragment)
        : lower.includes(item.title.toLocaleLowerCase()),
    )
    if (target)
      operations.push({ op: "update_item", draft_id: target.draft_id, fields: { priority: 1 } })
    const remove = /\b(?:remove|delete) (.+)/.exec(lower)
    const removed = draft.find(
      (item) => remove && item.title.toLocaleLowerCase().includes(remove[1].trim()),
    )
    if (removed) operations.push({ op: "remove_item", draft_id: removed.draft_id })
    const add = /^(?:also|add) (.+)/i.exec(payload.text.trim())
    if (add) {
      const item = makeItem(`m${draft.length + 1}`, add[1], aliases, payload.now, null)
      operations.push({ op: "add_item", item })
    }
    return { mode: "followup", operations }
  }

  const lines = payload.text
    .split(/\n|;/)
    .map((line) => line.trim())
    .filter(Boolean)
  const softOnly = lines.every((line) => SOFT_IDEA.test(line))
  const matched = lines.filter((line) =>
    aliases.some(
      (project) =>
        project.kind === "regular" &&
        line.toLocaleLowerCase().includes(project.name.toLocaleLowerCase()),
    ),
  )
  const newProjectName =
    !softOnly && matched.length === 0 && lines.length >= 2
      ? proposedName(lines[0], contextAlias)
      : null

  const seen = new Set<string>()
  const items: DraftItem[] = []
  for (const line of lines) {
    const item = makeItem(`m${items.length + 1}`, line, aliases, payload.now, newProjectName)
    const key = item.title.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    items.push(item)
  }
  return { mode: "draft", items }
}

function proposedName(firstLine: string, contextAlias: AliasProject | undefined) {
  if (contextAlias?.kind === "regular") return null
  const words = firstLine
    .replace(/^\s*(?:[-*]|\d+[.)])\s*/, "")
    .split(/\s+/)
    .filter((word) => !/^(also|please|the|and|then)$/i.test(word))
    .slice(0, 4)
  const name = words.join(" ").replace(/[\s,;:.]+$/, "")
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null
}
