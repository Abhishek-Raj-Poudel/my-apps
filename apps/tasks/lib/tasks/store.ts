import { useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"
import {
  COLUMNS,
  LEGACY_DEFAULT_COLUMNS,
  type BoardColumn,
  type Priority,
  type Project,
  type Task,
} from "./model"
import { todayISO } from "./domain"

export const STORAGE_KEY = "tasks.projects"
export const TEST_STORAGE_KEY = "tasks.test.projects"

export type { BoardColumn, Priority, Project, Task }

function normalizeTask(value: unknown, validStatuses: Set<string>): Task | null {
  if (typeof value !== "object" || value === null) return null
  const task = value as Record<string, unknown>
  if (typeof task.id !== "string" || typeof task.title !== "string") return null
  const fallbackStatus =
    task.status === "review" && validStatuses.has("done")
      ? "done"
      : ([...validStatuses][0] ?? "todo")
  const status =
    typeof task.status === "string" && validStatuses.has(task.status) ? task.status : fallbackStatus
  const priority = [1, 2, 3, 4].includes(task.priority as number) ? (task.priority as Priority) : 4
  const start = typeof task.start === "string" ? task.start : todayISO()
  const due = typeof task.due === "string" ? task.due : null
  const labels = Array.isArray(task.labels)
    ? task.labels.filter((label): label is string => typeof label === "string")
    : []
  const estimateMinutes =
    typeof task.estimateMinutes === "number" && Number.isFinite(task.estimateMinutes) && task.estimateMinutes > 0
      ? Math.round(task.estimateMinutes)
      : null
  const timeSpentSeconds =
    typeof task.timeSpentSeconds === "number" && Number.isFinite(task.timeSpentSeconds) && task.timeSpentSeconds > 0
      ? Math.floor(task.timeSpentSeconds)
      : 0
  const timerStartedAt =
    typeof task.timerStartedAt === "string" && task.timerStartedAt.length > 0 ? task.timerStartedAt : null
  const subtasks = Array.isArray(task.subtasks)
    ? task.subtasks
        .map((subtask) => normalizeTask(subtask, validStatuses))
        .filter((t): t is Task => t !== null)
    : undefined
  return {
    id: task.id,
    title: task.title,
    description: typeof task.description === "string" ? task.description : "",
    status,
    priority,
    start,
    due,
    hasDates: task.hasDates !== false,
    estimateMinutes,
    timeSpentSeconds,
    timerStartedAt,
    labels,
    subtasks,
  }
}

function normalizeProject(value: unknown): Project | null {
  if (typeof value !== "object" || value === null) return null
  const project = value as Record<string, unknown>
  if (typeof project.id !== "string" || typeof project.name !== "string") return null
  const storedColumns = Array.isArray(project.columns)
    ? project.columns.filter(
        (column): column is BoardColumn =>
          typeof column === "object" &&
          column !== null &&
          typeof (column as BoardColumn).key === "string" &&
          typeof (column as BoardColumn).label === "string",
      )
    : [...COLUMNS]
  const hasLegacyDefaults =
    storedColumns.length === LEGACY_DEFAULT_COLUMNS.length &&
    storedColumns.every(
      (column, index) =>
        column.key === LEGACY_DEFAULT_COLUMNS[index].key &&
        column.label === LEGACY_DEFAULT_COLUMNS[index].label,
    )
  const columns = hasLegacyDefaults ? [...COLUMNS] : storedColumns
  const safeColumns = columns.length > 0 ? columns : [...COLUMNS]
  const validStatuses = new Set(safeColumns.map((column) => column.key))
  const tasks = Array.isArray(project.tasks)
    ? project.tasks
        .map((task) => normalizeTask(task, validStatuses))
        .filter((task): task is Task => task !== null)
    : []
  const isDefault =
    typeof project.isDefault === "boolean"
      ? project.isDefault
      : project.name.toLowerCase() === "inbox"
  const archived = typeof project.archived === "boolean" ? project.archived : false
  return { id: project.id, name: project.name, isDefault, archived, columns: safeColumns, tasks }
}

export function seed(): Project[] {
  return [
    {
      id: crypto.randomUUID(),
      name: "Inbox",
      isDefault: true,
      archived: false,
      columns: [...COLUMNS],
      tasks: [],
    },
  ]
}

function loadLegacyProjects(): Project[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const projects = parsed
      .map(normalizeProject)
      .filter((project): project is Project => project !== null)
    return projects.length > 0 ? projects : null
  } catch {
    return null
  }
}

let localOnlyMode = false
export function loadLocalTestProjects() {
  localOnlyMode = true
  ownerId = null
  pendingWrites.length = 0
  revisions.clear()
  undoStack.length = 0
  redoStack.length = 0
  refreshHistorySnapshot()
  setSyncStatus(null)
  try {
    const raw = localStorage.getItem(TEST_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const stored = Array.isArray(parsed)
      ? parsed.map(normalizeProject).filter((project): project is Project => project !== null)
      : []
    projects = stored.length > 0 ? stored : seed()
  } catch {
    projects = seed()
  }
  notify()
}

const NO_PROJECTS: Project[] = []
let projects: Project[] | null = null
const listeners = new Set<() => void>()
let ownerId: string | null = null
let loadedForUser: string | null = null
const revisions = new Map<string, number>()
const pendingWrites: Array<{ label: string; coalesceKey?: string; run: () => Promise<void> }> = []
let writesRunning = false
const RETRY_BASE_DELAY = 2000
const RETRY_MAX_DELAY = 30_000
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = RETRY_BASE_DELAY
let syncStatus = { error: null as string | null, conflict: false }
const EMPTY_SYNC_STATUS = { error: null, conflict: false }
const pendingRealtimeRevisions = new Map<string, number>()
let pendingRealtimeForce = false

function cacheKey(userId: string) {
  return "tasks.projects.cache." + userId
}

function saveProjectsCache(userId: string, nextProjects: Project[]) {
  if (typeof window === "undefined" || localOnlyMode) return
  try {
    const cachedRevisions: Record<string, number> = {}
    for (const project of nextProjects) {
      const rev = revisions.get(project.id)
      if (typeof rev === "number") cachedRevisions[project.id] = rev
    }
    window.localStorage.setItem(
      cacheKey(userId),
      JSON.stringify({ projects: nextProjects, revisions: cachedRevisions }),
    )
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function hydrateProjectsFromCache(userId: string): boolean {
  return hydrateFromCache(userId)
}

function hydrateFromCache(userId: string): boolean {
  if (typeof window === "undefined" || localOnlyMode) return false
  if (ownerId === userId && projects !== null && projects.length > 0) return true
  try {
    const raw = window.localStorage.getItem(cacheKey(userId))
    if (!raw) return false
    const parsed = JSON.parse(raw) as {
      projects?: unknown
      revisions?: Record<string, unknown>
    }
    if (!Array.isArray(parsed.projects)) return false
    const cached = parsed.projects
      .map(normalizeProject)
      .filter((project): project is Project => project !== null)
    if (cached.length === 0) return false
    if (!cached.some((project) => project.isDefault)) {
      const inbox = cached.find((project) => project.name.trim().toLowerCase() === "inbox")
      if (inbox) inbox.isDefault = true
    }
    ownerId = userId
    projects = cached
    if (parsed.revisions && typeof parsed.revisions === "object") {
      for (const [id, rev] of Object.entries(parsed.revisions)) {
        if (typeof rev === "number" && Number.isFinite(rev)) revisions.set(id, rev)
      }
    }
    notify()
    return true
  } catch {
    return false
  }
}

const HISTORY_LIMIT = 50
interface HistoryRecord {
  id: string
  label: string
  projects: Project[]
}
const undoStack: HistoryRecord[] = []
const redoStack: HistoryRecord[] = []
let recordingHistory = true
export interface HistoryView {
  entries: Array<{ id: string; label: string }>
  canUndo: boolean
  canRedo: boolean
}
const EMPTY_HISTORY: HistoryView = { entries: [], canUndo: false, canRedo: false }
let historySnapshot: HistoryView = EMPTY_HISTORY

function refreshHistorySnapshot() {
  historySnapshot = {
    entries: undoStack
      .slice()
      .reverse()
      .map(({ id, label }) => ({ id, label })),
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
  }
}

function countTasks(projects: Project[]): number {
  let total = 0
  const walk = (tasks: Task[]) => {
    for (const task of tasks) {
      total += 1
      walk(task.subtasks ?? [])
    }
  }
  for (const project of projects) walk(project.tasks)
  return total
}

function describeChange(before: Project[], after: Project[]): string {
  const beforeProjects = new Set(before.map((project) => project.id))
  const afterProjects = new Set(after.map((project) => project.id))
  if (afterProjects.size > beforeProjects.size) return "Added project"
  if (afterProjects.size < beforeProjects.size) return "Deleted project"
  const beforeTasks = countTasks(before)
  const afterTasks = countTasks(after)
  if (afterTasks > beforeTasks) return "Added task"
  if (afterTasks < beforeTasks) return "Deleted task"
  return "Updated task"
}

interface ProjectRow {
  id: string
  name: string
  is_default: boolean
  archived: boolean | null
  sort_order: number
  revision: number
}
interface ColumnRow {
  project_id: string
  key: string
  label: string
  position: number
}
interface TaskRow {
  id: string
  project_id: string
  parent_id: string | null
  title: string
  status_key: string
  priority: number
  labels: string[]
  description: string | null
  has_dates: boolean
  start_date: string
  due_date: string | null
  estimate_minutes: number | null
  time_spent_seconds: number | null
  timer_started_at: string | null
  position: number
}

export function notify() {
  for (const listener of listeners) listener()
}

function setSyncStatus(error: string | null, conflict = false) {
  syncStatus = { error, conflict }
  notify()
}

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return (error as { message: string }).message
  }
  return "Could not sync with Supabase."
}

async function writeProjectSnapshot(project: Project, sortOrder: number) {
  const supabase = createClient()
  const expectedRevision = revisions.get(project.id) ?? null
  const { data, error } = await supabase.rpc("save_project_snapshot", {
    p_project: project,
    p_expected_revision: expectedRevision,
    p_sort_order: sortOrder,
  })
  if (error) throw error
  revisions.set(project.id, Number(data))
}

async function flushWrites() {
  if (writesRunning || !ownerId) return
  writesRunning = true
  let droppedLabels: string[] | null = null
  while (pendingWrites.length > 0) {
    try {
      await pendingWrites[0].run()
      pendingWrites.shift()
      retryDelay = RETRY_BASE_DELAY
      if (pendingWrites.length === 0 && retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      setSyncStatus(null)
    } catch (error) {
      const message = errorMessage(error)
      if (/another device|changed on another device/i.test(message)) {
        const failed = pendingWrites.shift()
        if (failed) droppedLabels = [...new Set([...(droppedLabels ?? []), failed.label])]
        continue
      }
      setSyncStatus(message)
      scheduleRetry()
      break
    }
  }
  writesRunning = false
  if (droppedLabels) {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("tasks.dropped-writes", JSON.stringify(droppedLabels))
    }
    const [first] = droppedLabels
    setSyncStatus(
      first && first !== "your changes"
        ? 'Your unsaved changes were not saved because "' +
            first +
            '" changed on another device. Reload to get the latest version.'
        : "Your unsaved changes were not saved because a project changed on another device. Reload to get the latest version.",
      true,
    )
  }
  if (
    pendingWrites.length === 0 &&
    ownerId &&
    (pendingRealtimeForce || hasNewerRevision(pendingRealtimeRevisions, revisions))
  ) {
    const userId = ownerId
    pendingRealtimeRevisions.clear()
    pendingRealtimeForce = false
    void refreshProjectsFromRealtime(userId)
  } else if (pendingWrites.length === 0) {
    pendingRealtimeRevisions.clear()
    pendingRealtimeForce = false
  }
}

export function hasPendingWrites() {
  return pendingWrites.length > 0
}

function scheduleRetry() {
  if (typeof window === "undefined" || retryTimer !== null || !ownerId) return
  retryTimer = setTimeout(() => {
    retryTimer = null
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_DELAY)
    void flushWrites()
  }, retryDelay)
}

export function enqueueWrite(label: string, run: () => Promise<void>, coalesceKey?: string) {
  if (coalesceKey) {
    // Replace any queued (not yet running at index 0) write for the same key.
    const queuedIndex = pendingWrites.findIndex(
      (item, index) => index > 0 && item.coalesceKey === coalesceKey,
    )
    if (queuedIndex !== -1) {
      pendingWrites[queuedIndex] = { label, coalesceKey, run }
      void flushWrites()
      return
    }
  }
  pendingWrites.push({ label, coalesceKey, run })
  void flushWrites()
}

function toProjectTree(
  projectRows: ProjectRow[],
  columnRows: ColumnRow[],
  taskRows: TaskRow[],
): Project[] {
  const columnsByProject = new Map<string, ColumnRow[]>()
  for (const row of columnRows) {
    const rows = columnsByProject.get(row.project_id) ?? []
    rows.push(row)
    columnsByProject.set(row.project_id, rows)
  }
  const tasksByProject = new Map<string, TaskRow[]>()
  for (const row of taskRows) {
    const rows = tasksByProject.get(row.project_id) ?? []
    rows.push(row)
    tasksByProject.set(row.project_id, rows)
  }

  const hasExplicitDefault = projectRows.some((row) => row.is_default)

  return projectRows.map((row) => {
    revisions.set(row.id, row.revision)
    const columns = (columnsByProject.get(row.id) ?? [])
      .sort((a, b) => a.position - b.position)
      .map(({ key, label }) => ({ key, label }))
    const projectTasks = tasksByProject.get(row.id) ?? []
    const taskMap = new Map<string, Task>()
    const parentByTask = new Map<string, string | null>()
    for (const taskRow of projectTasks) {
      taskMap.set(taskRow.id, {
        id: taskRow.id,
        title: taskRow.title,
        description: taskRow.description ?? "",
        status: taskRow.status_key,
        priority: ([1, 2, 3, 4].includes(taskRow.priority) ? taskRow.priority : 4) as Priority,
        labels: Array.isArray(taskRow.labels) ? taskRow.labels : [],
        start: taskRow.start_date,
        due: taskRow.due_date,
        hasDates: taskRow.has_dates !== false,
        estimateMinutes:
          typeof taskRow.estimate_minutes === "number" && taskRow.estimate_minutes > 0
            ? Math.round(taskRow.estimate_minutes)
            : null,
        timeSpentSeconds:
          typeof taskRow.time_spent_seconds === "number" && taskRow.time_spent_seconds > 0
            ? Math.floor(taskRow.time_spent_seconds)
            : 0,
        timerStartedAt:
          typeof taskRow.timer_started_at === "string" && taskRow.timer_started_at.length > 0
            ? taskRow.timer_started_at
            : null,
        subtasks: [],
      })
      parentByTask.set(taskRow.id, taskRow.parent_id)
    }
    const rootTasks: Array<{ task: Task; position: number }> = []
    const positionById = new Map(projectTasks.map((task) => [task.id, task.position]))
    for (const rowTask of projectTasks) {
      const task = taskMap.get(rowTask.id)
      if (!task) continue
      const parentId = parentByTask.get(rowTask.id)
      const parent = parentId ? taskMap.get(parentId) : null
      if (parent) parent.subtasks!.push(task)
      else rootTasks.push({ task, position: rowTask.position })
    }
    for (const task of taskMap.values())
      task.subtasks?.sort((a, b) => (positionById.get(a.id) ?? 0) - (positionById.get(b.id) ?? 0))
    return {
      id: row.id,
      name: row.name,
      isDefault: row.is_default || (!hasExplicitDefault && row.name.trim().toLowerCase() === "inbox"),
      archived: row.archived ?? false,
      columns: columns.length > 0 ? columns : [...COLUMNS],
      tasks: rootTasks.sort((a, b) => a.position - b.position).map(({ task }) => task),
    }
  })
}

let activeLoad: { userId: string; promise: Promise<void> } | null = null

async function fetchProjectsFromSupabase(userId: string) {
  const supabase = createClient()
  const ownerChanged = ownerId !== userId
  const hadCache = hydrateFromCache(userId)
  ownerId = userId
  if (ownerChanged) {
    pendingWrites.length = 0
    undoStack.length = 0
    redoStack.length = 0
    refreshHistorySnapshot()
    if (!hadCache) {
      projects = NO_PROJECTS
      notify()
    }
  }
  setSyncStatus(null)

  const [projectResult, columnResult, taskResult] = await Promise.all([
    supabase
      .from("projects")
      .select("id,name,is_default,archived,sort_order,revision")
      .order("sort_order"),
    supabase.from("project_columns").select("project_id,key,label,position"),
    supabase
      .from("tasks")
      .select(
        "id,project_id,parent_id,title,description,status_key,priority,labels,start_date,due_date,has_dates,estimate_minutes,time_spent_seconds,timer_started_at,position",
      ),
  ])
  if (projectResult.error) throw projectResult.error
  if (columnResult.error) throw columnResult.error
  if (taskResult.error) throw taskResult.error
  pendingRealtimeRevisions.clear()
  pendingRealtimeForce = false
  loadedForUser = userId

  const projectRows = (projectResult.data ?? []) as ProjectRow[]
  const migrationMarker = "tasks.projects.migration." + userId
  const legacyProjects = typeof window === "undefined" ? null : loadLegacyProjects()
  if (projectRows.length > 0) {
    projects = toProjectTree(
      projectRows,
      (columnResult.data ?? []) as ColumnRow[],
      (taskResult.data ?? []) as TaskRow[],
    )
    saveProjectsCache(userId, projects)
    notify()
    if (
      legacyProjects &&
      typeof window !== "undefined" &&
      localStorage.getItem(migrationMarker) === "pending"
    ) {
      const remoteIds = new Set(projectRows.map((p) => p.id))
      for (const project of legacyProjects) {
        if (remoteIds.has(project.id)) continue
        await writeProjectSnapshot(project, projects.length)
        projects = [...projects, project]
        revisions.set(project.id, revisions.get(project.id) ?? 1)
      }
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(migrationMarker)
      saveProjectsCache(userId, projects)
      notify()
    }
    const projectsMissingColumns = projects.filter(
      (project) =>
        !(columnResult.data as ColumnRow[]).some((column) => column.project_id === project.id),
    )
    if (projectsMissingColumns.length > 0) {
      for (const project of projectsMissingColumns) {
        await writeProjectSnapshot(
          project,
          projects.findIndex((item) => item.id === project.id),
        )
      }
      saveProjectsCache(userId, projects)
    }
    return
  }
  const initialProjects = legacyProjects ?? seed()
  if (legacyProjects && typeof window !== "undefined")
    localStorage.setItem(migrationMarker, "pending")
  for (let index = 0; index < initialProjects.length; index += 1)
    await writeProjectSnapshot(initialProjects[index], index)
  if (legacyProjects && typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(migrationMarker)
  }
  projects = initialProjects
  saveProjectsCache(userId, projects)
  notify()
}

export function loadProjectsFromSupabase(userId: string): Promise<void> {
  if (activeLoad?.userId === userId) return activeLoad.promise
  const promise = fetchProjectsFromSupabase(userId).finally(() => {
    if (activeLoad?.promise === promise) activeLoad = null
  })
  activeLoad = { userId, promise }
  return promise
}

export function useSyncStatus() {
  return useSyncExternalStore(
    subscribe,
    () => syncStatus,
    () => EMPTY_SYNC_STATUS,
  )
}

export function retryPendingWrites(userId?: string) {
  setSyncStatus(null)
  if (retryTimer !== null) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
  retryDelay = RETRY_BASE_DELAY
  if (pendingWrites.length > 0) void flushWrites()
  else if (userId) void refreshProjectsFromRealtime(userId)
}

export async function reloadProjectsFromSupabase(userId: string) {
  hydrateFromCache(userId)
  if (loadedForUser === userId && projects !== null) return
  await loadProjectsFromSupabase(userId)
}

async function refreshProjectsFromRealtime(userId: string) {
  if (ownerId !== userId) return
  if (writesRunning || pendingWrites.length > 0) {
    return
  }
  try {
    await loadProjectsFromSupabase(userId)
  } catch (error) {
    setSyncStatus(errorMessage(error))
  }
}

export function hasNewerRevision(
  pending: Map<string, number>,
  local: Map<string, number>,
): boolean {
  for (const [id, revision] of pending) {
    if (revision > (local.get(id) ?? -1)) return true
  }
  return false
}

export function subscribeToProjectChanges(userId: string) {
  const supabase = createClient()
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  const pendingRevisions = new Map<string, number>()
  let forceRefresh = false
  const channel = supabase
    .channel("project-changes:" + userId)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "projects", filter: "owner_id=eq." + userId },
      (payload) => {
        const row = payload.new as { id?: string; revision?: unknown }
        const revision = Number(row.revision)
        if (
          payload.eventType === "DELETE" ||
          typeof row.id !== "string" ||
          !Number.isFinite(revision)
        ) {
          forceRefresh = true
        } else {
          pendingRevisions.set(row.id, Math.max(pendingRevisions.get(row.id) ?? 0, revision))
        }
        if (refreshTimer) clearTimeout(refreshTimer)
        refreshTimer = setTimeout(() => {
          if (writesRunning || pendingWrites.length > 0) {
            if (forceRefresh) pendingRealtimeForce = true
            for (const [id, rev] of pendingRevisions) {
              pendingRealtimeRevisions.set(id, Math.max(pendingRealtimeRevisions.get(id) ?? 0, rev))
            }
            pendingRevisions.clear()
            forceRefresh = false
            return
          }
          const needsRefresh = forceRefresh || hasNewerRevision(pendingRevisions, revisions)
          pendingRevisions.clear()
          forceRefresh = false
          if (needsRefresh) void refreshProjectsFromRealtime(userId)
        }, 150)
      },
    )
    .subscribe()
  return () => {
    if (refreshTimer) clearTimeout(refreshTimer)
    void supabase.removeChannel(channel)
  }
}

export function getProjects(): Project[] {
  return projects ?? NO_PROJECTS
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function commit(next: Project[], preferredWriteOrder: string[] = []) {
  const previous = projects ?? NO_PROJECTS
  const removedIds = previous
    .filter((project) => !next.some((item) => item.id === project.id))
    .map((project) => project.id)
  const changedIds = next
    .filter((project, index) => {
      const previousProject = previous.find((item) => item.id === project.id)
      const previousIndex = previous.findIndex((item) => item.id === project.id)
      return (
        !previousProject ||
        JSON.stringify(previousProject) !== JSON.stringify(project) ||
        previousIndex !== index
      )
    })
    .map((project) => project.id)
  const orderedChangedIds = [
    ...preferredWriteOrder.filter((id) => changedIds.includes(id)),
    ...changedIds.filter((id) => !preferredWriteOrder.includes(id)),
  ]

  if (recordingHistory && (removedIds.length > 0 || orderedChangedIds.length > 0)) {
    undoStack.push({
      id: crypto.randomUUID(),
      label: describeChange(previous, next),
      projects: structuredClone(previous),
    })
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift()
    redoStack.length = 0
    refreshHistorySnapshot()
  }

  projects = next
  notify()

  if (localOnlyMode) {
    try {
      localStorage.setItem(TEST_STORAGE_KEY, JSON.stringify(next))
    } catch {
      setSyncStatus("Could not save local test data in this browser.")
    }
    return
  }
  if (!ownerId || (removedIds.length === 0 && orderedChangedIds.length === 0)) return
  const userId = ownerId
  saveProjectsCache(userId, next)
  const changedNames = orderedChangedIds
    .map((id) => next.find((item) => item.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  const coalesceKey =
    removedIds.length === 0 && orderedChangedIds.length === 1
      ? "project:" + orderedChangedIds[0]
      : undefined
  enqueueWrite(
    changedNames.length > 0 ? changedNames.join(", ") : "your changes",
    async () => {
      if (ownerId !== userId) throw new Error("Account changed before pending data synced.")
      const supabase = createClient()
      for (const id of removedIds) {
        const { error } = await supabase.from("projects").delete().eq("id", id)
        if (error) throw error
        revisions.delete(id)
      }
      for (const id of orderedChangedIds) {
        const project = next.find((item) => item.id === id)
        if (!project) continue
        await writeProjectSnapshot(
          project,
          next.findIndex((item) => item.id === id),
        )
      }
      saveProjectsCache(userId, getProjects())
    },
    coalesceKey,
  )
}

export function useProjects(): Project[] {
  return useSyncExternalStore(subscribe, getProjects, () => NO_PROJECTS)
}

function applyHistorySnapshot(next: Project[]) {
  recordingHistory = false
  try {
    commit(next)
  } finally {
    recordingHistory = true
  }
}

export function undo(): boolean {
  const record = undoStack.pop()
  if (!record) return false
  redoStack.push({
    id: crypto.randomUUID(),
    label: record.label,
    projects: structuredClone(projects ?? NO_PROJECTS),
  })
  applyHistorySnapshot(record.projects)
  refreshHistorySnapshot()
  notify()
  return true
}

export function redo(): boolean {
  const record = redoStack.pop()
  if (!record) return false
  undoStack.push({
    id: crypto.randomUUID(),
    label: record.label,
    projects: structuredClone(projects ?? NO_PROJECTS),
  })
  applyHistorySnapshot(record.projects)
  refreshHistorySnapshot()
  notify()
  return true
}

/** Undo every change newer than the displayed history entry at `displayIndex`. */
export function undoTo(displayIndex: number) {
  const count = undoStack.length - displayIndex
  for (let index = 0; index < count; index += 1) if (!undo()) break
}

export function useTaskHistory(): HistoryView {
  return useSyncExternalStore(
    subscribe,
    () => historySnapshot,
    () => EMPTY_HISTORY,
  )
}
