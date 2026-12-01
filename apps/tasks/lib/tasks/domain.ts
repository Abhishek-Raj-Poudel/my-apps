import { COLUMNS, type BoardColumn, type Priority, type Project, type Task } from "./model"

const pad = (n: number) => String(n).padStart(2, "0")
export const toISO = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
export const fromISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
export const todayISO = () => toISO(new Date())

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
}

function makeDate(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? toISO(date)
    : null
}

export function parseDateWord(word: string): string | null {
  const w = word.toLowerCase()
  const today = new Date()
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  let match: RegExpMatchArray | null

  if (w === "today") return toISO(todayDay)
  if (w === "tomorrow" || w === "tmr") return toISO(addDays(todayDay, 1))
  if ((match = w.match(/^\+(\d{1,3})$/))) return toISO(addDays(todayDay, +match[1]))
  if (w in WEEKDAYS) {
    return toISO(addDays(todayDay, (WEEKDAYS[w] - todayDay.getDay() + 7) % 7 || 7))
  }
  if ((match = w.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    return makeDate(+match[1], +match[2], +match[3])
  }
  if ((match = w.match(/^(\d{1,2})\/(\d{1,2})$/))) {
    let iso = makeDate(todayDay.getFullYear(), +match[1], +match[2])
    if (iso && fromISO(iso) < todayDay) {
      iso = makeDate(todayDay.getFullYear() + 1, +match[1], +match[2])
    }
    return iso
  }
  return null
}

export interface ParsedTask {
  title: string
  description?: string
  priority: Priority
  start: string
  due: string | null
  status: string
  hasDates?: boolean
  labels?: string[]
}

export interface ProjectTaskImport {
  projectName: string
  task: ParsedTask & { id?: string }
}

export function parseQuick(text: string, columns: readonly BoardColumn[] = COLUMNS): ParsedTask {
  const out: ParsedTask = {
    title: "",
    priority: 4,
    start: "",
    due: null,
    hasDates: true,
    status: columns[0]?.key ?? "todo",
  }
  const words: string[] = []

  for (const token of text.trim().split(/\s+/)) {
    let match: RegExpMatchArray | null
    if ((match = token.match(/^!([1-4])?$/))) {
      out.priority = (match[1] ? +match[1] : 1) as Priority
      continue
    }
    if ((match = token.match(/^p([1-4])$/i))) {
      out.priority = +match[1] as Priority
      continue
    }
    if (token[0] === "@" && token.length > 1) {
      const date = parseDateWord(token.slice(1))
      if (date) {
        out.due = date
        continue
      }
    }
    if (token[0] === "~" && token.length > 1) {
      const date = parseDateWord(token.slice(1))
      if (date) {
        out.start = date
        continue
      }
    }
    if (token[0] === "#" && token.length > 1) {
      const query = token.slice(1).toLowerCase()
      const column = columns.find(
        (c) => c.key.startsWith(query) || c.label.toLowerCase().startsWith(query),
      )
      if (column) {
        out.status = column.key
        continue
      }
    }
    words.push(token)
  }

  out.title = words.join(" ")
  const today = todayISO()
  if (!out.start) out.start = out.due && out.due < today ? out.due : today
  if (out.due && out.due < out.start) out.due = out.start
  return out
}

export function formatDue(iso: string | null): string {
  if (!iso) return ""
  return fromISO(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

export function compareTasks(a: Task, b: Task): number {
  return (
    (a.due ?? "9999-12-31").localeCompare(b.due ?? "9999-12-31") ||
    a.priority - b.priority ||
    a.title.localeCompare(b.title)
  )
}

/** Sort orders for task lists: due (default), priority-first, or label-first. */
export type TaskSortKey = "due" | "priority" | "label"

export function compareByLabel(a: Task, b: Task): number {
  const aLabel = a.labels?.[0] ?? null
  const bLabel = b.labels?.[0] ?? null
  if (aLabel && bLabel && aLabel !== bLabel) return aLabel.localeCompare(bLabel)
  if (!!aLabel !== !!bLabel) return aLabel ? -1 : 1
  return a.priority - b.priority || compareTasks(a, b)
}

export function compareTasksSorted(a: Task, b: Task, sort: TaskSortKey): number {
  if (sort === "priority") return a.priority - b.priority || compareTasks(a, b)
  if (sort === "label") return compareByLabel(a, b)
  return compareTasks(a, b)
}

export function sortTaskTree(tasks: Task[], sort: TaskSortKey = "due"): Task[] {
  return [...tasks]
    .sort((a, b) => compareTasksSorted(a, b, sort))
    .map((task) =>
      task.subtasks && task.subtasks.length > 0
        ? { ...task, subtasks: sortTaskTree(task.subtasks, sort) }
        : task,
    )
}

export function collectLabels(tasks: Task[]): string[] {
  const labels = new Set<string>()
  function walk(items: Task[]) {
    for (const task of items) {
      for (const label of task.labels ?? []) labels.add(label)
      walk(task.subtasks ?? [])
    }
  }
  walk(tasks)
  return [...labels].sort((a, b) => a.localeCompare(b))
}

export function flattenTasks(tasks: Task[], depth = 0): { task: Task; depth: number }[] {
  return tasks.flatMap((task) => [{ task, depth }, ...flattenTasks(task.subtasks ?? [], depth + 1)])
}

export function doneColumnFor(columns: BoardColumn[]): BoardColumn | undefined {
  return (
    columns.find((column) => /^(done|complete|completed)$/i.test(column.label.trim())) ??
    columns[columns.length - 1]
  )
}

export function notDoneColumnFor(columns: BoardColumn[]): BoardColumn | undefined {
  const doneKey = doneColumnFor(columns)?.key
  return columns.find((column) => column.key !== doneKey) ?? columns[0]
}

export function isStatusDone(status: string, columns: BoardColumn[]): boolean {
  return status === "done" || doneColumnFor(columns)?.key === status
}

export function isTaskDone(task: Task, columns: BoardColumn[]): boolean {
  return isStatusDone(task.status, columns)
}

export function toggledStatusKey(status: string, columns: BoardColumn[]): string {
  if (isStatusDone(status, columns)) {
    return notDoneColumnFor(columns)?.key ?? status
  }
  return doneColumnFor(columns)?.key ?? "done"
}

export interface TodayTask {
  task: Task
  project: Project
  depth: number
}

function isDueToday(task: Task, project: Project, today: string) {
  if (isTaskDone(task, project.columns) || task.hasDates === false) return false
  const overdue = task.due !== null && task.due < today
  const inRange = task.start <= today && (task.due === null || task.due >= today)
  return overdue || inRange
}

export function getTodayTasks(projects: Project[], today: string): TodayTask[] {
  return projects
    .filter((project) => !project.archived)
    .flatMap((project) =>
      flattenTasks(project.tasks).map((item) => ({
        ...item,
        task: { ...item.task, subtasks: [] },
        project,
      })),
    )
    .filter(({ task, project }) => isDueToday(task, project, today))
    .sort((a, b) => compareTasks(a.task, b.task))
}

/**
 * Today's tasks as a tree, so the list can indent subtasks and collapse them.
 * A task whose parent is not due is lifted to its parent's level, so every due
 * task still appears exactly once.
 */
export function getTodayTaskTree(projects: Project[], today: string): Task[] {
  return projects
    .filter((project) => !project.archived)
    .flatMap((project) => {
      function walk(items: Task[]): Task[] {
        return items.flatMap((task) => {
          const subtasks = walk(task.subtasks ?? [])
          if (isDueToday(task, project, today)) return [{ ...task, subtasks }]
          return subtasks
        })
      }
      return walk(project.tasks)
    })
}
