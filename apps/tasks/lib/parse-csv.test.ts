import { describe, expect, it } from "vitest"

import { parseCsvTasks } from "./parse-csv"
import type { BoardColumn } from "./tasks"

const customColumns: BoardColumn[] = [
  { key: "backlog", label: "Backlog" },
  { key: "doing", label: "In progress" },
  { key: "shipped", label: "Shipped" },
]

function customProject(name: string): BoardColumn[] {
  return name === "Website" ? customColumns : []
}

describe("parseCsvTasks", () => {
  it("parses an exported custom-column project back to its status keys", () => {
    const result = parseCsvTasks(
      [
        "id,title,project,priority,start,due,has_dates,status",
        ",Write docs,Website,2,2026-11-15,,true,In progress",
      ].join("\n"),
      customProject,
    )

    expect(result.error).toBeNull()
    expect(result.tasks).toHaveLength(1)
    expect(result.tasks[0]).toMatchObject({
      title: "Write docs",
      projectName: "Website",
      priority: 2,
      start: "2026-11-15",
      due: null,
      status: "doing",
    })
  })

  it("names the project's own columns when a status is unknown", () => {
    const result = parseCsvTasks(
      ["title,project,start,status", "Write docs,Website,2026-11-15,Nope"].join("\n"),
      customProject,
    )

    expect(result.tasks).toHaveLength(0)
    expect(result.error).toBe("Row 2: status must be Backlog, In progress, or Shipped.")
  })

  it("falls back to the global columns for an unknown project", () => {
    const result = parseCsvTasks(
      [
        "title,project,start,status",
        "A,New project,2026-11-15,Doing",
        "B,New project,2026-11-15,",
      ].join("\n"),
      customProject,
    )

    expect(result.error).toBeNull()
    expect(result.tasks.map((task) => task.status)).toEqual(["doing", "todo"])
  })

  it("keeps commas, quotes and newlines inside quoted fields", () => {
    const result = parseCsvTasks(
      [
        "title,start,description",
        '"Fix the ""big"" one, now",2026-11-15,"Two lines',
        'of notes"',
      ].join("\n"),
    )

    expect(result.error).toBeNull()
    expect(result.tasks[0].title).toBe('Fix the "big" one, now')
    expect(result.tasks[0].description).toBe("Two lines\nof notes")
  })
})
