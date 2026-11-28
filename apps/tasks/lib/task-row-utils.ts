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
