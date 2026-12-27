import * as chrono from "chrono-node"

export type TaskInputTokenType = "date" | "start" | "priority" | "project" | "label" | "estimate"

export interface TaskInputToken {
  type: TaskInputTokenType
  start: number
  end: number
  value: string
}

export interface ParsedTaskInput {
  title: string
  date: string | null
  start: string | null
  priority: 1 | 2 | 3 | 4 | null
  project: string | null
  labels: string[]
  estimateMinutes: number | null
  tokens: TaskInputToken[]
}

export interface ParseTaskInputOptions {
  disabledTokens?: readonly TaskInputTokenType[]
}

function dateToIso(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function maskRange(text: string, start: number, end: number) {
  return `${text.slice(0, start)}${text.slice(start, end).replace(/\S/g, " ")}${text.slice(end)}`
}

function removeRanges(text: string, ranges: Array<Pick<TaskInputToken, "start" | "end">>) {
  return ranges
    .slice()
    .sort((a, b) => b.start - a.start)
    .reduce((value, range) => `${value.slice(0, range.start)} ${value.slice(range.end)}`, text)
    .replace(/\s+/g, " ")
    .trim()
}

function parseDurationMinutes(value: string): number | null {
  const text = value.trim().toLowerCase()
  if (!text) return null
  let total = 0
  let matched = false
  const re = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)/g
  let m: RegExpExecArray | null
  let lastIndex = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index !== lastIndex) return null
    matched = true
    lastIndex = re.lastIndex
    const amount = Number(m[1])
    if (!Number.isFinite(amount) || amount < 0) return null
    total += m[2].startsWith("h") ? amount * 60 : amount
  }
  if (matched) {
    if (lastIndex !== text.length) return null
    const minutes = Math.round(total)
    return minutes > 0 ? minutes : null
  }
  if (!/^\d+$/.test(text)) return null
  const minutes = Number(text)
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null
}

export function parseTaskInput(
  text: string,
  referenceDate: Date,
  options: ParseTaskInputOptions = {},
): ParsedTaskInput {
  const disabled = new Set(options.disabledTokens ?? [])
  const tokens: TaskInputToken[] = []
  let priority: ParsedTaskInput["priority"] = null
  let project: string | null = null
  const labels: string[] = []

  if (!disabled.has("priority")) {
    const priorityPattern = /(^|\s)(?:!!|!|p)([1-4])(?=\s|$)/gi
    for (const match of text.matchAll(priorityPattern)) {
      const start = (match.index ?? 0) + match[1].length
      const tokenText = match[0].slice(match[1].length)
      priority = Number(match[2]) as 1 | 2 | 3 | 4
      tokens.push({ type: "priority", start, end: start + tokenText.length, value: tokenText })
    }
  }

  if (!disabled.has("project")) {
    const projectPattern = /(^|\s)#([\p{L}\p{N}_-]+)/gu
    for (const match of text.matchAll(projectPattern)) {
      const start = (match.index ?? 0) + match[1].length
      project = match[2]
      tokens.push({
        type: "project",
        start,
        end: start + match[0].length - match[1].length,
        value: project,
      })
    }
  }

  if (!disabled.has("label")) {
    const labelPattern = /(^|\s)@([\p{L}\p{N}_-]+)/gu
    for (const match of text.matchAll(labelPattern)) {
      const start = (match.index ?? 0) + match[1].length
      labels.push(match[2])
      tokens.push({
        type: "label",
        start,
        end: start + match[0].length - match[1].length,
        value: match[2],
      })
    }
  }

  let estimateMinutes: number | null = null
  if (!disabled.has("estimate")) {
    const estimatePattern = /(^|\s)=([0-9]+(?:\.[0-9]+)?(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)?(?:[0-9]+(?:\.[0-9]+)?(?:m|min|mins|minute|minutes))?)(?=\s|$)/gi
    for (const match of text.matchAll(estimatePattern)) {
      const start = (match.index ?? 0) + match[1].length
      const minutes = parseDurationMinutes(match[2])
      if (!minutes) continue
      estimateMinutes = minutes
      tokens.push({
        type: "estimate",
        start,
        end: start + match[0].length - match[1].length,
        value: String(minutes),
      })
    }
  }

  let start: string | null = null
  if (!disabled.has("start")) {
    const startOffsetPattern = /(^|\s)~\+(\d{1,3})(?=\s|$)/g
    for (const match of text.matchAll(startOffsetPattern)) {
      const tokenStart = (match.index ?? 0) + match[1].length
      const shifted = new Date(referenceDate)
      shifted.setDate(shifted.getDate() + Number(match[2]))
      start = dateToIso(shifted)
      tokens.push({
        type: "start",
        start: tokenStart,
        end: tokenStart + match[0].length - match[1].length,
        value: start,
      })
    }

    const startWordPattern = /(^|\s)~(?![+\s])(\S.*)/g
    for (const match of text.matchAll(startWordPattern)) {
      const tokenStart = (match.index ?? 0) + match[1].length
      const phraseStart = tokenStart + 1
      const result = chrono.parse(text.slice(phraseStart), referenceDate, { forwardDate: true })[0]
      if (!result || result.index !== 0) continue
      start = dateToIso(result.date())
      tokens.push({
        type: "start",
        start: tokenStart,
        end: phraseStart + result.text.length,
        value: start,
      })
    }
  }

  let date: string | null = null
  if (!disabled.has("date")) {
    const offsetPattern = /(^|\s)@\+(\d{1,3})(?=\s|$)/g
    for (const match of text.matchAll(offsetPattern)) {
      const start = (match.index ?? 0) + match[1].length
      const shifted = new Date(referenceDate)
      shifted.setDate(shifted.getDate() + Number(match[2]))
      date = dateToIso(shifted)
      tokens.push({
        type: "date",
        start,
        end: start + match[0].length - match[1].length,
        value: date,
      })
    }
  }

  let maskedText = text
  for (const token of tokens.slice().sort((a, b) => b.start - a.start)) {
    maskedText = maskRange(maskedText, token.start, token.end)
  }

  if (!disabled.has("date") && !date) {
    const result = chrono.parse(maskedText, referenceDate, { forwardDate: true })[0]
    if (result) {
      const start = result.index
      const end = start + result.text.length
      date = dateToIso(result.date())
      tokens.push({ type: "date", start, end, value: date })
    }
  }

  tokens.sort((a, b) => a.start - b.start)
  return {
    title: removeRanges(text, tokens),
    date,
    start,
    priority,
    project,
    labels,
    estimateMinutes,
    tokens,
  }
}
