export const COLUMNS = [
  { key: "todo", label: "To do" },
  { key: "doing", label: "Doing" },
  { key: "done", label: "Done" },
] as const

export const LEGACY_DEFAULT_COLUMNS = [
  { key: "todo", label: "To do" },
  { key: "doing", label: "Doing" },
  { key: "review", label: "Review" },
  { key: "done", label: "Done" },
]

export interface BoardColumn {
  key: string
  label: string
}

export type Status = string
export type Priority = 1 | 2 | 3 | 4

export interface Task {
  id: string
  title: string
  description?: string
  status: Status
  priority: Priority
  labels?: string[]
  start: string
  due: string | null
  hasDates?: boolean
  /** Planned effort in whole minutes. */
  estimateMinutes?: number | null
  /** Accumulated tracked time in whole seconds (excludes a currently running timer). */
  timeSpentSeconds?: number
  /** When the timer is running, the ISO timestamp it was started/resumed. */
  timerStartedAt?: string | null
  subtasks?: Task[]
}

export interface Project {
  id: string
  name: string
  isDefault: boolean
  archived: boolean
  columns: BoardColumn[]
  tasks: Task[]
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  1: "High",
  2: "Medium",
  3: "Low",
  4: "None",
}

export const PRIORITY_COLORS: Record<Priority, string> = {
  1: "var(--priority-high)",
  2: "var(--priority-medium)",
  3: "var(--priority-low)",
  4: "var(--priority-none)",
}
