"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/components/reui/badge"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { isTaskDone } from "@/lib/tasks"
import type { Project } from "@/lib/tasks"
import { searchTasks } from "@/lib/task-search"

export function TaskSearchDialog({
  open,
  onOpenChange,
  projects,
  onOpenTask,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: Project[]
  onOpenTask: (project: Project, taskId: string) => void
}) {
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useMemo(() => searchTasks(projects, query), [projects, query])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery("")
      setActiveIndex(0)
    }
    onOpenChange(nextOpen)
  }

  function select(index: number) {
    const result = results[index]
    if (!result) return
    handleOpenChange(false)
    onOpenTask(result.project, result.task.id)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-3 p-4 sm:max-w-xl">
        <DialogTitle>Search tasks</DialogTitle>
        <DialogDescription className="sr-only">
          Search task titles, project names, and labels. Use the arrow keys to move through results.
        </DialogDescription>
        <div className="relative">
          <HugeiconsIcon
            icon={Search01Icon}
            aria-hidden="true"
            className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && results.length) {
                event.preventDefault()
                setActiveIndex((index) => (index + 1) % results.length)
              } else if (event.key === "ArrowUp" && results.length) {
                event.preventDefault()
                setActiveIndex((index) => (index - 1 + results.length) % results.length)
              } else if (event.key === "Enter" && results.length) {
                event.preventDefault()
                select(activeIndex)
              }
            }}
            placeholder="Search titles, projects, and labels"
            aria-label="Search tasks"
            autoComplete="off"
            className="pl-8"
          />
        </div>
        <div className="max-h-[min(60vh,28rem)] overflow-y-auto">
          {!query.trim() ? (
            <p role="status" className="px-2 py-6 text-center text-sm text-muted-foreground">
              Search tasks across your active projects.
            </p>
          ) : results.length === 0 ? (
            <p role="status" className="px-2 py-6 text-center text-sm text-muted-foreground">
              No matching tasks.
            </p>
          ) : (
            <div role="listbox" aria-label="Task search results" className="flex flex-col gap-1">
              {results.map(({ task, project }, index) => {
                const status =
                  project.columns.find((column) => column.key === task.status)?.label ?? task.status
                return (
                  <button
                    key={`${project.id}:${task.id}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={() => select(index)}
                    className={`flex min-w-0 flex-col gap-1 px-3 py-2 text-left transition-colors ${activeIndex === index ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"}`}
                  >
                    <span className="truncate text-sm font-medium">{task.title}</span>
                    <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{project.name}</span>
                      <span>{isTaskDone(task, project.columns) ? "Completed" : status}</span>
                      {task.labels?.map((label) => (
                        <Badge key={label} variant="secondary">
                          {label}
                        </Badge>
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
