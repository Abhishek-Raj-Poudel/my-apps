import { COLUMNS, todayISO, type BoardColumn, type Priority } from "@/lib/tasks"

import { validIsoDate, type CsvResult, type CsvTask } from "./parse-csv"

const TASK_LINE = /^(\s*)-\s+\[([ xX])\]\s+(.+)$/
const META_LINE = /^\s*-\s+([a-z_]+):\s*(.*)$/
const PRIORITIES: Record<string, Priority> = { high: 1, medium: 2, low: 3, none: 4 }

function statusKey(value: string, columns: BoardColumn[]) {
  const normalized = value.trim().toLocaleLowerCase()
  return columns.find(
    (column) =>
      column.key.toLocaleLowerCase() === normalized ||
      column.label.toLocaleLowerCase() === normalized,
  )?.key
}

function statusList(columns: BoardColumn[]) {
  const labels = columns.map((column) => column.label)
  if (labels.length <= 1) return labels[0] ?? ""
  return `${labels.slice(0, -1).join(", ")}${labels.length > 2 ? "," : ""} or ${labels[labels.length - 1]}`
}

/**
 * Parses the Markdown written by exportProjectMarkdown back into tasks. It is a
 * flat import (like CSV): nested bullets become tasks of the same project, while
 * the section heading supplies each task's status.
 */
export function parseMarkdownTasks(
  source: string,
  columnsForProject: (projectName: string) => BoardColumn[] = () => [...COLUMNS],
): CsvResult {
  try {
    const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/)
    const heading = lines.find((line) => /^#\s+/.test(line))
    const projectName = heading?.replace(/^#\s+/, "").trim() ?? ""
    const columns = columnsForProject(projectName)
    const fallbackStatus = columns[0]?.key ?? COLUMNS[0].key
    const tasks: CsvTask[] = []
    let status = fallbackStatus
    let lastTask: CsvTask | null = null

    function fail(line: number, message: string): CsvResult {
      return { tasks: [], error: `Line ${line}: ${message}` }
    }

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trimEnd()
      const lineNumber = index + 1

      const section = /^##\s+(.+)$/.exec(line)
      if (section) {
        const key = statusKey(section[1], columns)
        if (!key) return fail(lineNumber, `status must be ${statusList(columns)}.`)
        status = key
        lastTask = null
        continue
      }
      if (/^#\s+/.test(line)) {
        lastTask = null
        continue
      }

      const taskLine = TASK_LINE.exec(line)
      if (taskLine) {
        const title = taskLine[3].trim()
        if (!title) continue
        lastTask = {
          id: undefined,
          title,
          description: "",
          hasDates: true,
          projectName,
          priority: 4,
          start: todayISO(),
          due: null,
          status,
          labels: [],
        }
        tasks.push(lastTask)
        continue
      }

      const meta = META_LINE.exec(line)
      if (!meta || !lastTask) continue
      // The regex already consumed the first key; rebuild it as "key: value".
      const segments = meta[2].split(" · ")
      const pairs = [`${meta[1]}: ${segments[0] ?? ""}`, ...segments.slice(1)]
      for (const pair of pairs) {
        const separator = pair.indexOf(":")
        if (separator < 0) continue
        const key = pair.slice(0, separator).trim().toLocaleLowerCase()
        const value = pair.slice(separator + 1).trim()
        if (!value) continue
        switch (key) {
          case "id":
            lastTask.id = value
            break
          case "priority": {
            const priority = PRIORITIES[value.toLocaleLowerCase()] ?? Number(value)
            if (![1, 2, 3, 4].includes(priority)) {
              return fail(lineNumber, "priority must be 1–4, High, Medium, Low, or None.")
            }
            lastTask.priority = priority as Priority
            break
          }
          case "start":
            if (!validIsoDate(value)) return fail(lineNumber, "start must use YYYY-MM-DD.")
            lastTask.start = value
            break
          case "due":
            if (!validIsoDate(value)) return fail(lineNumber, "due must use YYYY-MM-DD.")
            lastTask.due = value
            break
          case "labels":
            lastTask.labels = value
              .split(/[,;]/)
              .map((label) => label.trim())
              .filter(Boolean)
            break
          case "description":
            lastTask.description = value
            break
          case "has_dates":
            lastTask.hasDates = value.toLocaleLowerCase() !== "false"
            break
          case "status": {
            const key = statusKey(value, columns)
            if (key) lastTask.status = key
            break
          }
        }
      }
    }

    for (const task of tasks) {
      if (task.due && task.due < task.start) task.due = task.start
    }

    return tasks.length
      ? { tasks, error: null }
      : { tasks: [], error: "No tasks with a title were found in this Markdown file." }
  } catch (error) {
    return {
      tasks: [],
      error: error instanceof Error ? error.message : "Could not parse this Markdown file.",
    }
  }
}
