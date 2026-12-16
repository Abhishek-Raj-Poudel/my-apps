import { describe, expect, it } from "vitest"

import {
  COLUMNS,
  addTask,
  compareTasks,
  flattenTasks,
  fromISO,
  getProjects,
  getTodayTasks,
  getTodayTaskTree,
  hasNewerRevision,
  isTaskDone,
  loadLocalTestProjects,
  notDoneColumnFor,
  redo,
  renameProject,
  sortTaskTree,
  toISO,
  toggledStatusKey,
  undo,
  type BoardColumn,
  type Project,
  type Task,
} from "./tasks"

function task(patch: Partial<Task>): Task {
  return {
    id: patch.title ?? "id",
    title: "",
    status: "todo",
    priority: 4,
    start: "2026-11-11",
    due: null,
    ...patch,
  }
}

describe("hasNewerRevision", () => {
  it("ignores the echo of our own write and accepts another device's revision", () => {
    const local = new Map([
      ["a", 5],
      ["b", 2],
    ])

    expect(hasNewerRevision(new Map([["a", 5]]), local)).toBe(false)
    expect(hasNewerRevision(new Map([["a", 6]]), local)).toBe(true)
    expect(hasNewerRevision(new Map([["unknown", 1]]), local)).toBe(true)
  })
})

describe("compareTasks", () => {
  it("sorts by due date, then priority, then title, with undated tasks last", () => {
    const tasks = [
      task({ title: "Undated high", priority: 1 }),
      task({ title: "Later", due: "2026-11-20" }),
      task({ title: "Sooner low", due: "2026-11-12", priority: 3 }),
      task({ title: "Sooner high", due: "2026-11-12", priority: 1 }),
    ]

    expect(tasks.sort(compareTasks).map((item) => item.title)).toEqual([
      "Sooner high",
      "Sooner low",
      "Later",
      "Undated high",
    ])
  })

  it("keeps overdue tasks above dated and undated tasks", () => {
    const tasks = [
      task({ title: "Later high", due: "2026-11-20", priority: 1 }),
      task({ title: "Overdue low", due: "2026-11-11", priority: 3 }),
      task({ title: "Today", due: "2026-11-13", priority: 2 }),
    ]

    expect(tasks.sort(compareTasks).map((item) => item.title)).toEqual([
      "Overdue low",
      "Today",
      "Later high",
    ])
  })
})

describe("flattenTasks", () => {
  it("walks subtasks depth-first with their depth", () => {
    const parent = task({ title: "Parent", subtasks: [task({ title: "Child" })] })

    expect(flattenTasks([parent]).map(({ task: item, depth }) => [item.title, depth])).toEqual([
      ["Parent", 0],
      ["Child", 1],
    ])
  })
})

describe("sortTaskTree", () => {
  it("sorts each sibling group and keeps subtasks under their parents", () => {
    const a2 = task({ title: "A2", due: "2026-11-12" })
    const a1 = task({ title: "A1", due: "2026-11-14" })
    const a = task({ title: "A", due: "2026-11-12", subtasks: [a1, a2] })
    const b = task({ title: "B", due: "2026-11-13" })

    const sorted = sortTaskTree([b, a])

    expect(sorted.map((item) => item.title)).toEqual(["A", "B"])
    expect(sorted[0].subtasks?.map((item) => item.title)).toEqual(["A2", "A1"])
    expect(flattenTasks(sorted).map(({ task: item }) => item.title)).toEqual(["A", "A2", "A1", "B"])
  })
})

describe("sortTaskTree with a sort key", () => {
  it("sorts by priority with due/title tie-breaks and keeps subtasks nested", () => {
    const child = task({ title: "Child", priority: 4, due: "2026-11-20" })
    const high = task({ title: "High", priority: 1, due: "2026-11-19" })
    const low = task({ title: "Low", priority: 3, due: "2026-11-12", subtasks: [child] })

    const sorted = sortTaskTree([low, high], "priority")

    expect(sorted.map((item) => item.title)).toEqual(["High", "Low"])
    expect(sorted[1].subtasks?.[0].title).toBe("Child")
  })

  it("sorts by first label, unlabelled last, then priority", () => {
    const tasks = [
      task({ title: "No label", priority: 1 }),
      task({ title: "Zebra", priority: 4, labels: ["zebra"] }),
      task({ title: "Apple", priority: 3, labels: ["apple"] }),
    ]

    expect(sortTaskTree(tasks, "label").map((item) => item.title)).toEqual([
      "Apple",
      "Zebra",
      "No label",
    ])
  })
})

describe("local dates", () => {
  it("round-trips a calendar date without a UTC shift", () => {
    expect(toISO(fromISO("2026-11-13"))).toBe("2026-11-13")
  })
})

describe("isTaskDone", () => {
  const custom: BoardColumn[] = [
    { key: "todo", label: "To do" },
    { key: "shipped", label: "Shipped" },
  ]
  it("matches a done column by label, not only the literal done key", () => {
    expect(isTaskDone(task({ status: "shipped" }), custom)).toBe(true)
    expect(isTaskDone(task({ status: "todo" }), custom)).toBe(false)
    expect(isTaskDone(task({ status: "done" }), custom)).toBe(true)
  })
})

describe("done column toggling", () => {
  const custom: BoardColumn[] = [
    { key: "todo", label: "To do" },
    { key: "doing", label: "Doing" },
    { key: "shipped", label: "Shipped" },
  ]

  it("picks the first non-done column when un-completing", () => {
    expect(notDoneColumnFor([...COLUMNS])?.key).toBe("todo")
    expect(notDoneColumnFor(custom)?.key).toBe("todo")
    expect(notDoneColumnFor([{ key: "done", label: "Done" }])?.key).toBe("done")
  })

  it("completes and un-completes with built-in and custom columns", () => {
    expect(toggledStatusKey("todo", [...COLUMNS])).toBe("done")
    expect(toggledStatusKey("doing", [...COLUMNS])).toBe("done")
    expect(toggledStatusKey("done", [...COLUMNS])).toBe("todo")

    expect(toggledStatusKey("todo", custom)).toBe("shipped")
    expect(toggledStatusKey("doing", custom)).toBe("shipped")
    expect(toggledStatusKey("shipped", custom)).toBe("todo")
  })
})

describe("getTodayTasks", () => {
  const project: Project = {
    id: "p",
    name: "Project",
    isDefault: false,
    archived: false,
    columns: [...COLUMNS],
    tasks: [
      task({ title: "Overdue", start: "2026-11-10", due: "2026-11-11" }),
      task({ title: "Started today", start: "2026-11-13", due: "2026-11-14" }),
      task({ title: "Starts tomorrow", start: "2026-11-14", due: "2026-11-15" }),
      task({ title: "Undated", start: "2026-11-13", due: null }),
    ],
  }

  it("keeps overdue and tasks whose window includes today, drops future starts", () => {
    expect(getTodayTasks([project], "2026-11-13").map((item) => item.task.title)).toEqual([
      "Overdue",
      "Started today",
      "Undated",
    ])
  })

  it("lists each matching task once — a today subtask is not duplicated and future ones stay out", () => {
    const child = task({ title: "Child", start: "2026-11-13", due: null })
    const future = task({ title: "Future child", start: "2026-11-20", due: null })
    const parent = task({
      title: "Parent",
      start: "2026-11-13",
      due: null,
      subtasks: [child, future],
    })
    const nested: Project = {
      id: "p",
      name: "Project",
      isDefault: false,
      archived: false,
      columns: [...COLUMNS],
      tasks: [parent],
    }

    const items = getTodayTasks([nested], "2026-11-13")
    const flat = flattenTasks(items.map((item) => item.task))

    expect(items.map((item) => item.task.title).sort()).toEqual(["Child", "Parent"])
    expect(new Set(flat.map(({ task }) => task.id)).size).toBe(flat.length)
    expect(items.map((item) => item.depth)).toEqual([1, 0])
  })
})

describe("getTodayTaskTree", () => {
  const project: Project = {
    id: "p",
    name: "Project",
    isDefault: false,
    archived: false,
    columns: [...COLUMNS],
    tasks: [],
  }

  it("keeps a due subtask nested under its due parent", () => {
    const nested: Project = {
      ...project,
      tasks: [
        task({
          title: "Parent",
          start: "2026-11-13",
          due: null,
          subtasks: [task({ title: "Child", start: "2026-11-13", due: null })],
        }),
      ],
    }
    const tree = getTodayTaskTree([nested], "2026-11-13")
    expect(tree.map((item) => item.title)).toEqual(["Parent"])
    expect(tree[0].subtasks?.map((item) => item.title)).toEqual(["Child"])
  })

  it("lifts a due subtask when its parent is not due", () => {
    const nested: Project = {
      ...project,
      tasks: [
        task({
          title: "Future parent",
          start: "2026-11-20",
          due: null,
          subtasks: [task({ title: "Due child", start: "2026-11-13", due: null })],
        }),
      ],
    }
    expect(getTodayTaskTree([nested], "2026-11-13").map((item) => item.title)).toEqual([
      "Due child",
    ])
  })
})

describe("undo and redo", () => {
  it("restores the previous state and can redo the change", () => {
    loadLocalTestProjects()
    const projectId = getProjects()[0].id
    const before = getProjects()[0].tasks.length

    addTask(projectId, {
      title: "Undo me",
      priority: 4,
      start: "2026-11-13",
      due: null,
      status: "todo",
      labels: [],
    })
    expect(getProjects()[0].tasks).toHaveLength(before + 1)

    expect(undo()).toBe(true)
    expect(getProjects()[0].tasks).toHaveLength(before)

    expect(redo()).toBe(true)
    expect(getProjects()[0].tasks).toHaveLength(before + 1)
  })

  it("does nothing when there is no history", () => {
    loadLocalTestProjects()
    expect(undo()).toBe(false)
    expect(redo()).toBe(false)
  })
})

import { getQuadrant, patchForQuadrant, QUADRANTS } from "./task-row-utils"

describe("patchForQuadrant", () => {
  const today = new Date(2026, 11, 16) // 2026-12-16

  it("moves any task into any target quadrant while preserving already-valid axes", () => {
    const samples = [
      task({ title: "P1 urgent", priority: 1, start: "2026-12-16", due: "2026-12-16" }),
      task({ title: "P2 scheduled", priority: 2, start: "2026-12-16", due: "2026-12-25" }),
      task({ title: "P3 urgent", priority: 3, start: "2026-12-16", due: "2026-12-16" }),
      task({ title: "P4 later", priority: 4, start: "2026-12-16", due: null }),
    ]

    for (const sample of samples) {
      for (const target of QUADRANTS) {
        const patch = patchForQuadrant(sample, target.key, today)
        const updated = { ...sample, ...patch }
        expect(getQuadrant(updated, today)).toBe(target.key)
      }
    }
  })

  it("keeps P1 priority when moving between do-first and schedule", () => {
    const p1 = task({ title: "P1", priority: 1, start: "2026-12-16", due: "2026-12-16" })
    const patch = patchForQuadrant(p1, "schedule", today)
    expect(patch.priority).toBeUndefined()
    expect(patch.due).toBe("2026-12-18")
  })
})

describe("renameProject", () => {
  it("renames the target project, trims the name, and leaves the rest untouched", () => {
    loadLocalTestProjects()
    const before = getProjects()
    const target = before.find((project) => !project.isDefault) ?? before[0]

    renameProject(target.id, "  Renamed project  ")

    const after = getProjects()
    expect(after.find((project) => project.id === target.id)?.name).toBe("Renamed project")
    expect(
      after.filter((project) => project.id !== target.id).map((project) => project.name),
    ).toEqual(before.filter((project) => project.id !== target.id).map((project) => project.name))
  })

  it("ignores blank names and unknown project ids", () => {
    loadLocalTestProjects()
    const before = getProjects().map((project) => project.name)

    renameProject(getProjects()[0].id, "   ")
    renameProject("missing-project", "Ghost")

    expect(getProjects().map((project) => project.name)).toEqual(before)
  })
})
