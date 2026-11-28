import { beforeEach, describe, expect, it } from "vitest"

import { COLUMNS, getProjects } from "@/lib/tasks"
import type { Project } from "@/lib/tasks/model"
import { commit } from "@/lib/tasks/store"

import { applyDraft } from "./apply-draft"
import type { DraftItem } from "./schema"

function project(id: string, name: string, isDefault = false): Project {
  return { id, name, isDefault, archived: false, columns: [...COLUMNS], tasks: [] }
}

function item(
  id: string,
  title: string,
  destination: DraftItem["destination"],
  due = "",
): DraftItem {
  return {
    draft_id: id,
    title,
    description: "",
    destination,
    due_date: due,
    priority: 4,
    confidence: 0.9,
    original_text: title,
  }
}

describe("applyDraft", () => {
  beforeEach(() => {
    commit([project("inbox", "Inbox", true), project("kucho", "Kucho")])
  })

  it("creates tasks in the right projects and creates new projects once", () => {
    applyDraft([
      item("1", "Fix navbar", { type: "existing", project_id: "kucho" }),
      item("2", "Random idea", { type: "inbox" }),
      item("3", "Website rework", { type: "new_project", name: "Website" }),
      item("4", "Write docs", { type: "new_project", name: "Website" }),
    ])

    const projects = getProjects()
    expect(projects.find((p) => p.name === "Kucho")?.tasks.map((t) => t.title)).toEqual([
      "Fix navbar",
    ])
    expect(projects.find((p) => p.name === "Inbox")?.tasks.map((t) => t.title)).toEqual([
      "Random idea",
    ])
    const website = projects.find((p) => p.name === "Website")
    expect(website?.tasks.map((t) => t.title)).toEqual(["Website rework", "Write docs"])

    const undated = projects.flatMap((p) => p.tasks).every((t) => t.due === null && !t.hasDates)
    expect(undated).toBe(true)
  })

  it("keeps due dates on approved items", () => {
    applyDraft([item("1", "Pay invoice", { type: "inbox" }, "2026-11-20")])
    const task = getProjects().find((p) => p.isDefault)?.tasks[0]
    expect(task).toMatchObject({ title: "Pay invoice", start: "2026-11-20", due: "2026-11-20" })
    expect(task?.hasDates).toBe(true)
  })
})
