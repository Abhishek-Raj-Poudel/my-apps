import { PRIORITY_LABELS, isTaskDone, type Project, type Task } from "@/lib/tasks"

// A leading =, +, -, @, tab or CR turns a cell into a formula when the file is
// opened in a spreadsheet. A single quote in front of the value makes it inert.
const FORMULA_PREFIX = /^[=+\-@\t\r]/

function csvCell(value: string | number) {
  const text = String(value)
  const escaped = FORMULA_PREFIX.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(escaped) ? `"${escaped.replaceAll('"', '""')}"` : escaped
}

function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function projectFilename(project: Project) {
  return (
    project.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  )
}

export function buildProjectCsv(project: Project) {
  const rows: (string | number)[][] = [
    [
      "id",
      "title",
      "description",
      "project",
      "priority",
      "start",
      "due",
      "has_dates",
      "status",
      "labels",
      "parent",
    ],
  ]

  function appendTasks(tasks: Task[], parent = "") {
    for (const task of tasks) {
      const status =
        project.columns.find((column) => column.key === task.status)?.label ?? task.status
      rows.push([
        task.id,
        task.title,
        task.description ?? "",
        project.name,
        task.priority,
        task.start,
        task.due ?? "",
        task.hasDates === false ? "false" : "true",
        status,
        (task.labels ?? []).join(";"),
        parent,
      ])
      appendTasks(task.subtasks ?? [], task.title)
    }
  }

  appendTasks(project.tasks)
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`
}

export function exportProjectCsv(project: Project) {
  const csv = buildProjectCsv(project)
  downloadFile(`${projectFilename(project)}.csv`, csv, "text/csv;charset=utf-8")
}

export function buildProjectMarkdown(project: Project): string {
  function renderTasks(tasks: Task[], depth: number, lines: string[]) {
    for (const task of tasks) {
      const indent = "  ".repeat(depth)
      lines.push(`${indent}- [${isTaskDone(task, project.columns) ? "x" : " "}] ${task.title}`)
      const meta: string[] = []
      meta.push(`id: ${task.id}`)
      meta.push(
        `status: ${project.columns.find((column) => column.key === task.status)?.label ?? task.status}`,
      )
      if (task.priority !== 4) meta.push(`priority: ${PRIORITY_LABELS[task.priority]}`)
      if (task.start) meta.push(`start: ${task.start}`)
      if (task.due) meta.push(`due: ${task.due}`)
      if (task.labels?.length) meta.push(`labels: ${task.labels.join(", ")}`)
      if (task.description) meta.push(`description: ${task.description.replace(/\s*\n\s*/g, " ")}`)
      if (task.hasDates === false) meta.push("has_dates: false")
      lines.push(`${indent}  - ${meta.join(" · ")}`)
      renderTasks(task.subtasks ?? [], depth + 1, lines)
    }
  }

  const lines = [`# ${project.name}`, ""]
  for (const column of project.columns) {
    const tasks = project.tasks.filter((task) => task.status === column.key)
    if (tasks.length === 0) continue
    lines.push(`## ${column.label}`, "")
    renderTasks(tasks, 0, lines)
    lines.push("")
  }

  return lines.join("\n").trimEnd() + "\n"
}

export function exportProjectMarkdown(project: Project) {
  downloadFile(
    `${projectFilename(project)}.md`,
    buildProjectMarkdown(project),
    "text/markdown;charset=utf-8",
  )
}
