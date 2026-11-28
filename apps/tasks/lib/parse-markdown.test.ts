import { describe, expect, it } from "vitest"

import { buildProjectMarkdown } from "./export-tasks"
import { parseMarkdownTasks } from "./parse-markdown"
import type { Project, Task } from "./tasks"

const columns = [
  { key: "todo", label: "To do" },
  { key: "done", label: "Done" },
]

function task(patch: Partial<Task>): Task {
  return {
    id: crypto.randomUUID(),
    title: "Task",
    priority: 4,
    start: "2026-11-16",
    due: null,
    hasDates: true,
    status: "todo",
    ...patch,
  }
}

const project: Project = {
  id: "p1",
  name: "Markdown Project",
  isDefault: true,
  archived: false,
  columns,
  tasks: [
    task({
      id: "parent-1",
      title: "Parent",
      priority: 1,
      labels: ["work", "home"],
      description: "Some notes",
      start: "2026-11-16",
      due: "2026-11-20",
      subtasks: [task({ id: "child-1", title: "Subtask", status: "done" })],
    }),
    task({ id: "done-1", title: "Finished", status: "done", hasDates: false }),
  ],
}

describe("parseMarkdownTasks", () => {
  it("round-trips the exported Markdown layout", () => {
    const result = parseMarkdownTasks(buildProjectMarkdown(project), () => columns)

    expect(result.error).toBeNull()
    expect(result.tasks.map((item) => item.title)).toEqual(["Parent", "Subtask", "Finished"])
    expect(result.tasks[0]).toMatchObject({
      id: "parent-1",
      priority: 1,
      labels: ["work", "home"],
      description: "Some notes",
      start: "2026-11-16",
      due: "2026-11-20",
      status: "todo",
      hasDates: true,
    })
    expect(result.tasks[1].status).toBe("done")
    expect(result.tasks[2]).toMatchObject({ status: "done", hasDates: false })
  })

  it("uses the project heading when no resolver is given", () => {
    const markdown = "# My project\n\n## To do\n\n- [ ] One\n"
    const result = parseMarkdownTasks(markdown)
    expect(result.error).toBeNull()
    expect(result.tasks[0].projectName).toBe("My project")
  })

  it("reports malformed dates and files without tasks", () => {
    const badDate = "# P\n\n## To do\n\n- [ ] Bad\n  - start: nope\n"
    expect(parseMarkdownTasks(badDate).error).toMatch(/start must use YYYY-MM-DD/)
    expect(parseMarkdownTasks("# P\n\n## To do\n").error).toMatch(/No tasks with a title/)
  })
})
