import { COLUMNS, type Priority, type Project, type Task } from "./model"
import type { ParsedTask, ProjectTaskImport } from "./domain"
import { fromISO, toISO } from "./domain"
import { commit, getProjects } from "./store"

export function addTask(projectId: string, parsed: ParsedTask): string {
  const task: Task = {
    id: crypto.randomUUID(),
    title: parsed.title,
    description: parsed.description ?? "",
    status: parsed.status,
    priority: parsed.priority,
    labels: parsed.labels ?? [],
    start: parsed.start,
    due: parsed.due,
    hasDates: parsed.hasDates ?? true,
    estimateMinutes: parsed.estimateMinutes ?? null,
    timeSpentSeconds: 0,
    timerStartedAt: null,
    subtasks: [],
  }
  commit(
    getProjects().map((project) =>
      project.id === projectId ? { ...project, tasks: [...project.tasks, task] } : project,
    ),
  )
  return task.id
}

export function addProject(name: string): string {
  const project: Project = {
    id: crypto.randomUUID(),
    name,
    isDefault: false,
    archived: false,
    columns: [...COLUMNS],
    tasks: [],
  }
  commit([...getProjects(), project])
  return project.id
}

export function importTasksByProject(rows: ProjectTaskImport[]) {
  const current = getProjects()
  const next = [...current]
  const projectIds = new Map<string, string>()

  for (const { projectName, task: parsed } of rows) {
    const name = projectName.trim()
    const normalizedName = name.toLocaleLowerCase()
    let projectId = projectIds.get(normalizedName)

    if (!projectId) {
      let project = next.find((item) => item.name.trim().toLocaleLowerCase() === normalizedName)
      if (!project) {
        project = {
          id: crypto.randomUUID(),
          name,
          isDefault: false,
          archived: false,
          columns: [...COLUMNS],
          tasks: [],
        }
        next.push(project)
      }
      projectId = project.id
      projectIds.set(normalizedName, projectId)
    }

    const projectIndex = next.findIndex((item) => item.id === projectId)
    const project = next[projectIndex]
    const status = project.columns.some((column) => column.key === parsed.status)
      ? parsed.status
      : (project.columns.find(
          (column) =>
            column.label.toLocaleLowerCase() ===
            COLUMNS.find((item) => item.key === parsed.status)?.label.toLocaleLowerCase(),
        )?.key ??
        project.columns[0]?.key ??
        parsed.status)
    const patch: Partial<Task> = {
      title: parsed.title,
      description: parsed.description ?? "",
      status,
      priority: parsed.priority,
      labels: parsed.labels ?? [],
      start: parsed.start,
      due: parsed.due,
      hasDates: parsed.hasDates ?? true,
    }
    const title = parsed.title.trim().toLocaleLowerCase()
    const matches = (task: Task) =>
      parsed.id ? task.id === parsed.id : task.title.trim().toLocaleLowerCase() === title

    function updateMatching(tasks: Task[]): { tasks: Task[]; updated: boolean } {
      for (let index = 0; index < tasks.length; index += 1) {
        const task = tasks[index]
        if (matches(task)) {
          const updated = [...tasks]
          updated[index] = { ...task, ...patch }
          return { tasks: updated, updated: true }
        }
        if (task.subtasks?.length) {
          const nested = updateMatching(task.subtasks)
          if (nested.updated) {
            const updated = [...tasks]
            updated[index] = { ...task, subtasks: nested.tasks }
            return { tasks: updated, updated: true }
          }
        }
      }
      return { tasks, updated: false }
    }

    const result = updateMatching(project.tasks)
    next[projectIndex] = result.updated
      ? { ...project, tasks: result.tasks }
      : {
          ...project,
          tasks: [
            ...result.tasks,
            {
              id: crypto.randomUUID(),
              title: parsed.title,
              description: parsed.description ?? "",
              status,
              priority: parsed.priority,
              labels: parsed.labels ?? [],
              start: parsed.start,
              due: parsed.due,
              hasDates: parsed.hasDates ?? true,
              estimateMinutes: parsed.estimateMinutes ?? null,
              timeSpentSeconds: 0,
              timerStartedAt: null,
              subtasks: [],
            },
          ],
        }
  }
  commit(next)
  return projectIds.values().next().value ?? ""
}

export function addBoardColumn(projectId: string, label: string) {
  const cleanLabel = label.trim()
  if (!cleanLabel) return
  const base =
    cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "column"
  commit(
    getProjects().map((project) => {
      if (project.id !== projectId) return project
      const existing = new Set(project.columns.map((column) => column.key))
      let key = base
      let suffix = 2
      while (existing.has(key)) key = `${base}-${suffix++}`
      return { ...project, columns: [...project.columns, { key, label: cleanLabel }] }
    }),
  )
}

export function reorderBoardColumns(projectId: string, orderedKeys: string[]) {
  commit(
    getProjects().map((project) => {
      if (project.id !== projectId) return project
      const byKey = new Map(project.columns.map((column) => [column.key, column]))
      const ordered = orderedKeys
        .map((key) => byKey.get(key))
        .filter((column): column is { key: string; label: string } => !!column)
      for (const column of project.columns) {
        if (!ordered.some((item) => item.key === column.key)) ordered.push(column)
      }
      return { ...project, columns: ordered }
    }),
  )
}

function moveTasksFromColumn(tasks: Task[], removedKey: string, targetKey: string): Task[] {
  return tasks.map((task) => ({
    ...task,
    status: task.status === removedKey ? targetKey : task.status,
    subtasks: task.subtasks ? moveTasksFromColumn(task.subtasks, removedKey, targetKey) : undefined,
  }))
}

export function removeBoardColumn(projectId: string, key: string) {
  commit(
    getProjects().map((project) => {
      if (project.id !== projectId || project.columns.length <= 1) return project
      const index = project.columns.findIndex((column) => column.key === key)
      if (index === -1) return project
      const target = project.columns[index + 1] ?? project.columns[index - 1]
      return {
        ...project,
        columns: project.columns.filter((column) => column.key !== key),
        tasks: moveTasksFromColumn(project.tasks, key, target.key),
      }
    }),
  )
}

export function deleteProject(id: string) {
  if (getProjects().find((project) => project.id === id)?.isDefault) return
  commit(getProjects().filter((project) => project.id !== id))
}

export function archiveProject(id: string) {
  const current = getProjects()
  const project = current.find((item) => item.id === id)
  if (!project || project.isDefault || project.archived) return
  commit(current.map((item) => (item.id === id ? { ...item, archived: true } : item)))
}

export function unarchiveProject(id: string) {
  const current = getProjects()
  commit(current.map((item) => (item.id === id ? { ...item, archived: false } : item)))
}

export function renameProject(projectId: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) return
  const current = getProjects()
  const project = current.find((item) => item.id === projectId)
  if (!project || project.name === trimmed) return
  commit(current.map((item) => (item.id === projectId ? { ...item, name: trimmed } : item)))
}

export function addSubtask(
  projectId: string,
  parentTaskId: string,
  parsed: {
    title: string
    description?: string
    status: string
    priority: Priority
    labels?: string[]
    start: string
    due: string | null
    hasDates?: boolean
    estimateMinutes?: number | null
  },
) {
  const subtask: Task = {
    id: crypto.randomUUID(),
    title: parsed.title,
    description: parsed.description ?? "",
    status: parsed.status,
    priority: parsed.priority,
    labels: parsed.labels ?? [],
    start: parsed.start,
    due: parsed.due,
    hasDates: parsed.hasDates ?? true,
    estimateMinutes: parsed.estimateMinutes ?? null,
    timeSpentSeconds: 0,
    timerStartedAt: null,
    subtasks: [],
  }
  commit(
    getProjects().map((project) =>
      project.id === projectId
        ? {
            ...project,
            tasks: project.tasks.map((task) => {
              if (task.id !== parentTaskId) return task
              const parentStart = fromISO(task.start)
              const parentEnd = task.due ? fromISO(task.due) : parentStart
              let subStart = fromISO(subtask.start)
              let subEnd = subtask.due ? fromISO(subtask.due) : subStart
              if (subStart < parentStart) subStart = parentStart
              if (subEnd > parentEnd) subEnd = parentEnd
              if (toISO(subEnd) < toISO(subStart)) subEnd = subStart
              return {
                ...task,
                subtasks: [
                  ...(task.subtasks ?? []),
                  {
                    ...subtask,
                    start: toISO(subStart),
                    due:
                      toISO(subEnd) === toISO(subStart)
                        ? (subtask.due ?? toISO(subStart))
                        : toISO(subEnd),
                  },
                ],
              }
            }),
          }
        : project,
    ),
  )
  return subtask.id
}

export function updateTask(projectId: string, taskId: string, patch: Partial<Omit<Task, "id">>) {
  commit(
    getProjects().map((project) => {
      if (project.id !== projectId) return project
      function update(items: Task[]): Task[] {
        return items.map((task) => {
          if (task.id === taskId) {
            const next = { ...task, ...patch }
            if (
              "status" in patch &&
              project.columns.every((column) => column.key !== next.status)
            ) {
              next.status = project.columns[0]?.key ?? next.status
            }
            if ("start" in patch) {
              const start = fromISO(next.start)
              const end = next.due ? fromISO(next.due) : start
              if (end < start) next.due = toISO(start)
            }
            if ("due" in patch && next.due !== null && next.due < next.start) next.due = next.start
            if ((patch.priority === 1 || next.priority === 1) && !next.due) next.due = next.start
            return next
          }
          if (task.subtasks?.length) return { ...task, subtasks: update(task.subtasks) }
          return task
        })
      }
      return { ...project, tasks: update(project.tasks) }
    }),
  )
}

function deleteTaskRecursive(tasks: Task[], taskId: string): Task[] {
  return tasks
    .filter((task) => task.id !== taskId)
    .map((task) =>
      task.subtasks?.length
        ? { ...task, subtasks: deleteTaskRecursive(task.subtasks, taskId) }
        : task,
    )
}

export function deleteTask(projectId: string, taskId: string) {
  commit(
    getProjects().map((project) =>
      project.id === projectId
        ? { ...project, tasks: deleteTaskRecursive(project.tasks, taskId) }
        : project,
    ),
  )
}

export function duplicateTask(projectId: string, taskId: string) {
  const project = getProjects().find((item) => item.id === projectId)
  if (!project) return null
  function find(tasks: Task[]): Task | null {
    for (const task of tasks) {
      if (task.id === taskId) return task
      const nested = find(task.subtasks ?? [])
      if (nested) return nested
    }
    return null
  }
  const source = find(project.tasks)
  if (!source) return null
  function clone(task: Task, root = false): Task {
    return {
      ...task,
      id: crypto.randomUUID(),
      title: root ? `${task.title} copy` : task.title,
      timeSpentSeconds: 0,
      timerStartedAt: null,
      subtasks: task.subtasks?.map((subtask) => clone(subtask)),
    }
  }
  const copy = clone(source, true)
  commit(
    getProjects().map((item) =>
      item.id === projectId ? { ...item, tasks: [...item.tasks, copy] } : item,
    ),
  )
  return copy.id
}

export function moveTask(projectId: string, targetProjectId: string, taskId: string) {
  if (projectId === targetProjectId) return
  const projects = getProjects()
  const source = projects.find((p) => p.id === projectId)
  if (!source) return
  function findTask(tasks: Task[], id: string): { task: Task | null; parentList: Task[] | null } {
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === id) return { task: tasks[i], parentList: tasks }
      if (tasks[i].subtasks) {
        const found = findTask(tasks[i].subtasks!, id)
        if (found.task) return found
      }
    }
    return { task: null, parentList: null }
  }
  const found = findTask(source.tasks, taskId)
  if (!found.task) return
  const taskToMove = found.task
  const next = getProjects().map((project) => {
    if (project.id === projectId)
      return { ...project, tasks: deleteTaskRecursive(project.tasks, taskId) }
    if (project.id === targetProjectId) return { ...project, tasks: [...project.tasks, taskToMove] }
    return project
  })
  commit(next, [targetProjectId, projectId])
}

export function reorderProjects(projectIds: string[]) {
  const current = getProjects()
  const map = new Map(current.map((p) => [p.id, p]))
  const reordered = projectIds.map((id) => map.get(id)).filter((p): p is Project => !!p)
  for (const p of current) if (!reordered.find((r) => r.id === p.id)) reordered.push(p)
  commit(reordered)
}
