"use client"

import { useProjects, flattenTasks, unarchiveProject } from "@/lib/tasks"

export function ArchiveView() {
  const projects = useProjects()
  const archived = projects.filter((project) => project.archived)

  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">Archive</h1>
      {archived.length === 0 ? (
        <p className="text-sm text-muted-foreground">No archived projects.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {archived.map((project) => (
            <li
              key={project.id}
              className="flex items-center justify-between gap-2 rounded-md border p-3"
            >
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">{project.name}</span>
                <span className="text-xs text-muted-foreground">
                  {flattenTasks(project.tasks).length} tasks
                </span>
              </div>
              <button
                type="button"
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                onClick={() => unarchiveProject(project.id)}
              >
                Unarchive
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
