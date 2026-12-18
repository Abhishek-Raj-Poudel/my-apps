import type { Project, Task } from "@/lib/tasks/model"

export type TaskSearchResult = { task: Task; project: Project }

export function normalizeTaskTitle(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
}

function damerauLevenshtein(a: string, b: string) {
  const maxDistance = a.length + b.length
  const matrix = Array.from({ length: a.length + 2 }, () => Array<number>(b.length + 2).fill(0))
  matrix[0][0] = maxDistance
  for (let row = 0; row <= a.length; row++) {
    matrix[row + 1][0] = maxDistance
    matrix[row + 1][1] = row
  }
  for (let column = 0; column <= b.length; column++) {
    matrix[0][column + 1] = maxDistance
    matrix[1][column + 1] = column
  }

  const lastSeen = new Map<string, number>()
  for (let row = 1; row <= a.length; row++) {
    let lastMatchColumn = 0
    for (let column = 1; column <= b.length; column++) {
      const previousRow = lastSeen.get(b[column - 1]) ?? 0
      const previousColumn = lastMatchColumn
      let cost = 1
      if (a[row - 1] === b[column - 1]) {
        cost = 0
        lastMatchColumn = column
      }
      matrix[row + 1][column + 1] = Math.min(
        matrix[row][column] + cost,
        matrix[row + 1][column] + 1,
        matrix[row][column + 1] + 1,
        matrix[previousRow][previousColumn] +
          (row - previousRow - 1) +
          1 +
          (column - previousColumn - 1),
      )
    }
    lastSeen.set(a[row - 1], row)
  }
  return matrix[a.length + 1][b.length + 1]
}

export function titleSimilarity(a: string, b: string) {
  const left = normalizeTaskTitle(a)
  const right = normalizeTaskTitle(b)
  if (!left || !right) return 0
  return 1 - damerauLevenshtein(left, right) / Math.max(left.length, right.length)
}

function visit(tasks: Task[], fn: (task: Task) => void) {
  for (const task of tasks) {
    fn(task)
    visit(task.subtasks ?? [], fn)
  }
}

export function searchTasks(projects: Project[], query: string): TaskSearchResult[] {
  const needle = normalizeTaskTitle(query)
  if (!needle) return []
  const results: TaskSearchResult[] = []
  for (const project of projects) {
    if (project.archived) continue
    visit(project.tasks, (task) => {
      const haystack = normalizeTaskTitle(
        [task.title, project.name, ...(task.labels ?? [])].join(" "),
      )
      if (haystack.includes(needle)) results.push({ task, project })
    })
  }
  return results
}

export function findSimilarTasks(projects: Project[], title: string): TaskSearchResult[] {
  const normalized = normalizeTaskTitle(title)
  if (!normalized) return []
  const results: TaskSearchResult[] = []
  for (const project of projects) {
    if (project.archived) continue
    visit(project.tasks, (task) => {
      const existing = normalizeTaskTitle(task.title)
      if (
        existing === normalized ||
        (normalized.length >= 5 &&
          existing.length >= 5 &&
          titleSimilarity(normalized, existing) >= 0.82)
      ) {
        results.push({ task, project })
      }
    })
  }
  return results
}
