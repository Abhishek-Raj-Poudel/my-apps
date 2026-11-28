"use client"

import {
  Delete01Icon,
  DragDropVerticalIcon,
  Folder01Icon,
  SparklesIcon,
  ArrowDown01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/components/reui/badge"
import { TaskDatePicker, TaskPriorityPicker } from "@/components/task-pickers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { fromISO, toISO, type Project } from "@/lib/tasks"
import type { DraftItem } from "@/lib/ai/schema"

export function TaskPreviewItem({
  item,
  projects,
  proposedNames,
  onChange,
  onDelete,
}: {
  item: DraftItem
  projects: Project[]
  proposedNames: string[]
  onChange: (patch: Partial<DraftItem>) => void
  onDelete: () => void
}) {
  const inbox = projects.find((project) => project.isDefault)
  const destination = item.destination
  let currentValue = ""
  let currentLabel = inbox?.name ?? "Project"
  if (destination.type === "new_project") {
    currentValue = `new:${destination.name}`
    currentLabel = `New: ${destination.name}`
  } else if (destination.type === "inbox") {
    currentValue = inbox?.id ?? ""
    currentLabel = inbox?.name ?? "Inbox"
  } else {
    currentValue = destination.project_id
    currentLabel =
      projects.find((project) => project.id === destination.project_id)?.name ?? "Project"
  }

  function handleSelect(value: string) {
    if (value === (inbox?.id ?? "")) {
      onChange({ destination: { type: "inbox" } })
    } else if (value.startsWith("new:")) {
      onChange({ destination: { type: "new_project", name: value.slice(4) } })
    } else {
      onChange({ destination: { type: "existing", project_id: value } })
    }
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", item.draft_id)
        event.dataTransfer.effectAllowed = "move"
      }}
    >
      <HugeiconsIcon
        icon={DragDropVerticalIcon}
        aria-hidden="true"
        className="cursor-grab text-muted-foreground"
      />
      <Input
        value={item.title}
        aria-label="Task title"
        onChange={(event) => onChange({ title: event.target.value })}
        className="min-w-48 flex-1"
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="shrink-0"
              aria-label={`Project: ${currentLabel}`}
            />
          }
        >
          <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
          <span className="truncate">{currentLabel}</span>
          <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-48">
          <DropdownMenuRadioGroup value={currentValue} onValueChange={handleSelect}>
            {inbox ? (
              <DropdownMenuRadioItem value={inbox.id}>{inbox.name}</DropdownMenuRadioItem>
            ) : null}
            {projects
              .filter((project) => project.id !== inbox?.id)
              .map((project) => (
                <DropdownMenuRadioItem key={project.id} value={project.id}>
                  {project.name}
                </DropdownMenuRadioItem>
              ))}
            {proposedNames.map((name) => (
              <DropdownMenuRadioItem key={name} value={`new:${name}`}>
                New: {name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <TaskDatePicker
        mode="single"
        compact
        value={item.due_date ? fromISO(item.due_date) : undefined}
        label={item.due_date || "No due date"}
        onSelect={(date) => onChange({ due_date: date ? toISO(date) : "" })}
      />
      <TaskPriorityPicker value={item.priority} onSelect={(priority) => onChange({ priority })} />
      {item.confidence < 0.6 ? <Badge variant="warning-light">Low confidence</Badge> : null}
      {item.destination.type === "new_project" ? (
        <Badge variant="info-light">
          <HugeiconsIcon icon={SparklesIcon} aria-hidden="true" />
          New: {item.destination.name}
        </Badge>
      ) : null}
      {item.destination.type === "inbox" ? <Badge variant="outline">Inbox</Badge> : null}
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        aria-label={`Remove ${item.title}`}
        onClick={onDelete}
      >
        <HugeiconsIcon icon={Delete01Icon} aria-hidden="true" />
      </Button>
    </div>
  )
}
