import { getProjects, importTasksByProject, todayISO, type ProjectTaskImport } from "@/lib/tasks"

import type { DraftItem } from "./schema"

/** Approve a draft through the existing batch import (new projects first, one commit). */
export function applyDraft(items: DraftItem[]): string {
  const projects = getProjects()
  const nameById = new Map(projects.map((project) => [project.id, project.name]))
  const inboxName = projects.find((project) => project.isDefault)?.name ?? "Inbox"

  const rows: ProjectTaskImport[] = items.map((item) => {
    const projectName =
      item.destination.type === "existing"
        ? (nameById.get(item.destination.project_id) ?? inboxName)
        : item.destination.type === "new_project"
          ? item.destination.name
          : inboxName
    return {
      projectName,
      task: {
        title: item.title,
        description: item.description,
        status: "todo",
        priority: item.priority,
        labels: [],
        start: item.due_date || todayISO(),
        due: item.due_date || null,
        hasDates: Boolean(item.due_date),
      },
    }
  })
  return importTasksByProject(rows)
}
