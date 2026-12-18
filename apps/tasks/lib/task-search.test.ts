import { describe, expect, it } from "vitest"
import { findSimilarTasks, normalizeTaskTitle, searchTasks, titleSimilarity } from "./task-search"
import type { Project } from "@/lib/tasks/model"

const projects: Project[] = [
  {
    id: "p1",
    name: "Work",
    isDefault: false,
    archived: false,
    columns: [{ key: "todo", label: "To do" }],
    tasks: [
      {
        id: "t1",
        title: "Write release notes",
        status: "todo",
        priority: 4,
        start: "",
        due: null,
        labels: ["release"],
        subtasks: [
          { id: "t2", title: "Review draft", status: "done", priority: 4, start: "", due: null },
        ],
      },
    ],
  },
  {
    id: "p2",
    name: "Archive",
    isDefault: false,
    archived: true,
    columns: [],
    tasks: [
      { id: "t3", title: "Write release notes", status: "todo", priority: 4, start: "", due: null },
    ],
  },
]

describe("task search helpers", () => {
  it("normalizes case, punctuation, and spacing", () => {
    expect(normalizeTaskTitle("  WRITE---Release   Notes! ")).toBe("write release notes")
  })

  it("finds nested and completed tasks by title, project, or label and excludes archived projects", () => {
    expect(searchTasks(projects, "review draft").map(({ task }) => task.id)).toEqual(["t2"])
    expect(searchTasks(projects, "work").map(({ task }) => task.id)).toEqual(["t1", "t2"])
    expect(searchTasks(projects, "release").map(({ task }) => task.id)).toEqual(["t1"])
  })

  it("matches typo-close titles but ignores unrelated titles", () => {
    expect(titleSimilarity("recieve package", "receive package")).toBeGreaterThanOrEqual(0.82)
    expect(findSimilarTasks(projects, "Write release notez").map(({ task }) => task.id)).toEqual([
      "t1",
    ])
    expect(findSimilarTasks(projects, "unrelated thing")).toEqual([])
  })

  it("flags exact short titles after punctuation normalization", () => {
    const shortTitleProjects = [
      {
        ...projects[0],
        tasks: [
          { id: "short", title: "Go!", status: "todo", priority: 4 as const, start: "", due: null },
        ],
      },
    ]
    expect(findSimilarTasks(shortTitleProjects, " go ").map(({ task }) => task.id)).toEqual([
      "short",
    ])
  })
})
