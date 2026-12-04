export function formatRelativeDate(iso: string | null, today = new Date()): string | null {
  if (!iso) return null
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diff = Math.round((dateStart.getTime() - todayStart.getTime()) / 86400000)

  if (diff === 0) return "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  if (diff > 1 && diff <= 6) return date.toLocaleDateString(undefined, { weekday: "long" })
  if (diff < -1) return null

  const sameYear = date.getFullYear() === today.getFullYear()
  return sameYear
    ? date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

export function relativeDateTone(
  iso: string | null,
  today = new Date(),
): "today" | "tomorrow" | "later" | "overdue" | null {
  if (!iso) return null
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diff = Math.round((dateStart.getTime() - todayStart.getTime()) / 86400000)
  if (diff === 0) return "today"
  if (diff === 1) return "tomorrow"
  if (diff < 0) return "overdue"
  return "later"
}

/** Urgency buckets for the Eisenhower date pill, derived from the end date. */
export type UrgencyTier = "overdue" | "today" | "soon" | "later" | "none"

/** Design accent colors: red/orange/yellow/gray for overdue→later urgency. */
export const URGENCY_TIER_COLORS: Record<UrgencyTier, string> = {
  overdue: "#e5484d",
  today: "#e5484d",
  soon: "#f76b15",
  later: "#f5c400",
  none: "#9a9a9a",
}

/** Filled checkbox colors per priority: red/orange/yellow/gray. */
export const PRIORITY_FILL_COLORS: Record<number, string> = {
  1: "#e5484d",
  2: "#f76b15",
  3: "#f5c400",
  4: "#9a9a9a",
}

/** Whole days from today until the end date; null when there is no end date. */
export function daysUntil(iso: string | null, today: Date = new Date()): number | null {
  if (!iso) return null
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((dateStart.getTime() - todayStart.getTime()) / 86400000)
}

/** Urgency tier: overdue/today (red), 1-3 days (orange), 4-7 days (yellow), 8+ (gray). */
export function urgencyFor(iso: string | null, today: Date = new Date()): UrgencyTier {
  const diff = daysUntil(iso, today)
  if (diff === null) return "none"
  if (diff < 0) return "overdue"
  if (diff === 0) return "today"
  if (diff <= 3) return "soon"
  if (diff <= 7) return "later"
  return "none"
}

/** Date pill label: "by today", "by tomorrow", or "by Dec 9". */
export function formatUrgencyLabel(iso: string | null, today: Date = new Date()): string | null {
  if (!iso) return null
  const diff = daysUntil(iso, today)
  if (diff === 0) return "by today"
  if (diff === 1) return "by tomorrow"
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  const sameYear = date.getFullYear() === today.getFullYear()
  const base = date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  const year = sameYear ? "" : ` ${date.getFullYear()}`
  return `by ${base}${year}`
}

/** Urgent means the end date is overdue, today, or tomorrow (diff <= 1). */
export function isUrgent(due: string | null, today: Date = new Date()): boolean {
  const diff = daysUntil(due, today)
  if (diff === null) return false
  return diff <= 1
}

/** Important means priority P1 or P2. */
export function isImportant(priority: number | null | undefined): boolean {
  return priority === 1 || priority === 2
}

export type QuadrantKey = "do-first" | "schedule" | "quick-wins" | "later"

export interface Quadrant {
  key: QuadrantKey
  name: string
  subtitle: string
}

export const QUADRANTS: Quadrant[] = [
  { key: "do-first", name: "Do First", subtitle: "Important and urgent" },
  { key: "schedule", name: "Schedule", subtitle: "Important, not urgent" },
  { key: "quick-wins", name: "Quick Wins", subtitle: "Not important, urgent" },
  { key: "later", name: "Later", subtitle: "Not important, not urgent" },
]

export function getQuadrant(
  task: { priority?: number | null; due?: string | null },
  today: Date = new Date(),
): QuadrantKey {
  const urgent = isUrgent(task.due ?? null, today)
  const important = isImportant(task.priority)
  const isP1 = task.priority === 1
  if (isP1 && urgent) return "do-first"
  if (important) return "schedule"
  if (urgent) return "quick-wins"
  return "later"
}
