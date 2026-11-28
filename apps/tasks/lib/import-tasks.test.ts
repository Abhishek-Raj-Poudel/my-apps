import { describe, expect, it } from "vitest"

import { getProjects, importTasksByProject, loadLocalTestProjects, type ParsedTask } from "./tasks"

function row(
  title: string,
  patch: Partial<ParsedTask> & { id?: string } = {},
): { projectName: string; task: ParsedTask & { id?: string } } {
  return {
    projectName: "Inbox",
    task: {
      title,
      priority: 4,
      start: "2026-11-13",
      due: null,
      status: "todo",
      hasDates: true,
      ...patch,
    },
  }
}

function inboxTasks() {
  return getProjects().find((project) => project.name === "Inbox")?.tasks ?? []
}

describe("importTasksByProject", () => {
  it("updates an existing task by title instead of duplicating it", () => {
    loadLocalTestProjects()
    importTasksByProject([row("Bulk update me")])
    importTasksByProject([row("Bulk update me", { priority: 1, status: "doing" })])

    const matches = inboxTasks().filter((task) => task.title === "Bulk update me")

    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({ priority: 1, status: "doing" })
  })

  it("updates by id when the CSV has one, even after a title change", () => {
    loadLocalTestProjects()
    importTasksByProject([row("Rename me")])
    const id = inboxTasks().find((task) => task.title === "Rename me")?.id

    importTasksByProject([row("Renamed", { id, priority: 2 })])

    const tasks = inboxTasks()
    expect(tasks.some((task) => task.title === "Rename me")).toBe(false)
    expect(tasks.find((task) => task.title === "Renamed")).toMatchObject({ id, priority: 2 })
  })
})
