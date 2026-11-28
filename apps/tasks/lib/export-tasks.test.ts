import { describe, expect, it } from "vitest"

import { buildProjectCsv } from "./export-tasks"
import type { Project, Task } from "./tasks"

const columns = [
  { key: "todo", label: "To do" },
  { key: "done", label: "Done" },
]

function project(tasks: Task[]): Project {
  return {
    id: "p1",
    name: "Test",
    isDefault: true,
    archived: false,
    columns,
    tasks,
  }
}

function task(patch: Partial<Task>): Task {
  return {
    id: "t1",
    title: "Task",
    priority: 4,
    start: "2026-11-15",
    due: null,
    hasDates: true,
    status: "todo",
    ...patch,
  }
}

describe("buildProjectCsv", () => {
  it("prefixes formula-like values with a single quote", () => {
    const csv = buildProjectCsv(
      project([
        task({ title: "=1+1" }),
        task({ title: "+cmd" }),
        task({ title: "@SUM(1)" }),
        task({ title: "normal" }),
      ]),
    )

    expect(csv).toContain("'=1+1")
    expect(csv).toContain("'+cmd")
    expect(csv).toContain("'@SUM(1)")
    expect(csv).toContain("normal")
  })

  it("still quotes fields containing commas, quotes or newlines", () => {
    const csv = buildProjectCsv(project([task({ title: 'a,b"c', description: "x\ny" })]))
    const row = csv.split("\r\n")[1]
    expect(row).toContain('"a,b""c"')
    expect(row).toContain('"x\ny"')
  })
})
