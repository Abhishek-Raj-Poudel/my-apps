import { COLUMNS, todayISO, type BoardColumn, type ParsedTask, type Priority } from "@/lib/tasks"

export interface CsvTask extends ParsedTask {
  id?: string
  projectName: string
}

export interface CsvResult {
  tasks: CsvTask[]
  error: string | null
}

function parseCsvRows(source: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (character === "," && !quoted) {
      row.push(field)
      field = ""
    } else if ((character === "\n" || character === "\r") && !quoted) {
      row.push(field)
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
      field = ""
      if (character === "\r" && source[index + 1] === "\n") index += 1
    } else {
      field += character
    }
  }

  if (quoted) throw new Error("The CSV has an unclosed quoted field.")
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

export function validIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function listLabels(columns: BoardColumn[]) {
  const labels = columns.map((column) => column.label)
  if (labels.length <= 1) return labels[0] ?? ""
  return `${labels.slice(0, -1).join(", ")}${labels.length > 2 ? "," : ""} or ${labels[labels.length - 1]}`
}

/**
 * Parses an exported CSV back into tasks. Exports write a project's own column
 * labels, so the resolver must return that project's columns; the global
 * defaults only apply to projects that do not exist yet.
 */
export function parseCsvTasks(
  source: string,
  columnsForProject: (projectName: string) => BoardColumn[] = () => [...COLUMNS],
): CsvResult {
  try {
    const rows = parseCsvRows(source.replace(/^\uFEFF/, ""))
    if (rows.length < 2) return { tasks: [], error: "Add a header row and at least one task." }
    const headers = rows[0].map((header) => header.trim().toLowerCase())
    const titleIndex = headers.indexOf("title")
    if (titleIndex === -1) return { tasks: [], error: "The CSV needs a title column." }

    const projectIndex = headers.indexOf("project")
    const idIndex = headers.indexOf("id")
    const priorityIndex = headers.indexOf("priority")
    const startIndex = headers.indexOf("start")
    const dueIndex = headers.indexOf("due")
    const statusIndex = headers.indexOf("status")
    const labelsIndex = headers.indexOf("labels")
    const descriptionIndex = headers.indexOf("description")
    const hasDatesIndex = headers.indexOf("has_dates")
    const priorityLabels: Record<string, Priority> = { high: 1, medium: 2, low: 3, none: 4 }
    const tasks: CsvTask[] = []

    for (let index = 1; index < rows.length; index += 1) {
      const row = rows[index]
      const title = row[titleIndex]?.trim() ?? ""
      if (!title) continue
      const rowNumber = index + 1
      const rawPriority = row[priorityIndex]?.trim().toLowerCase() ?? ""
      const priorityValue = rawPriority ? (priorityLabels[rawPriority] ?? Number(rawPriority)) : 4
      if (![1, 2, 3, 4].includes(priorityValue)) {
        return {
          tasks: [],
          error: `Row ${rowNumber}: priority must be 1–4, High, Medium, Low, or None.`,
        }
      }
      const rawStart = row[startIndex]?.trim() ?? ""
      const start = rawStart || todayISO()
      if (!validIsoDate(start))
        return { tasks: [], error: `Row ${rowNumber}: start must use YYYY-MM-DD.` }
      const rawDue = row[dueIndex]?.trim() ?? ""
      if (rawDue && !validIsoDate(rawDue))
        return { tasks: [], error: `Row ${rowNumber}: due must use YYYY-MM-DD.` }
      const projectName = row[projectIndex]?.trim() ?? ""
      // An unknown project has no columns yet; its import will create it with the defaults.
      const resolvedColumns = columnsForProject(projectName)
      const columns = resolvedColumns.length > 0 ? resolvedColumns : [...COLUMNS]
      const rawStatus = row[statusIndex]?.trim().toLowerCase() ?? ""
      const column = columns.find(
        (item) => item.key.toLowerCase() === rawStatus || item.label.toLowerCase() === rawStatus,
      )
      if (rawStatus && !column) {
        return {
          tasks: [],
          error: `Row ${rowNumber}: status must be ${listLabels(columns)}.`,
        }
      }
      tasks.push({
        id: row[idIndex]?.trim() || undefined,
        title,
        description: row[descriptionIndex]?.trim() ?? "",
        hasDates: (row[hasDatesIndex] ?? "true").trim().toLowerCase() !== "false",
        projectName,
        priority: priorityValue as Priority,
        start,
        due: rawDue ? (rawDue < start ? start : rawDue) : null,
        status: column?.key ?? columns[0]?.key ?? COLUMNS[0].key,
        labels: (row[labelsIndex] ?? "")
          .split(";")
          .map((label) => label.trim())
          .filter(Boolean),
      })
    }

    return tasks.length
      ? { tasks, error: null }
      : { tasks: [], error: "No tasks with a title were found in this CSV." }
  } catch (error) {
    return {
      tasks: [],
      error: error instanceof Error ? error.message : "Could not parse this CSV.",
    }
  }
}
