"use client"

import { useState } from "react"
import { Add01Icon, XIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { TaskPreviewItem } from "@/components/ai/task-preview-item"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Project } from "@/lib/tasks"
import type { DraftItem } from "@/lib/ai/schema"

export interface PreviewGroup {
  key: string
  label: string
  items: DraftItem[]
  isNew: boolean
}

export function buildPreviewGroups(items: DraftItem[], projects: Project[]): PreviewGroup[] {
  const groups: PreviewGroup[] = []
  const newNames = new Set<string>()
  const inboxItems: DraftItem[] = []

  for (const project of projects) {
    const projectItems = items.filter(
      (item) => item.destination.type === "existing" && item.destination.project_id === project.id,
    )
    if (projectItems.length === 0) continue
    if (project.isDefault) {
      inboxItems.push(...projectItems)
    } else {
      groups.push({
        key: `project:${project.id}`,
        label: project.name,
        items: projectItems,
        isNew: false,
      })
    }
  }
  for (const item of items) {
    const destination = item.destination
    if (destination.type === "new_project") {
      newNames.add(destination.name)
    } else if (destination.type === "inbox") {
      inboxItems.push(item)
    } else if (!projects.some((project) => project.id === destination.project_id)) {
      inboxItems.push(item)
    }
  }
  for (const name of newNames) {
    groups.push({
      key: `new:${name}`,
      label: name,
      items: items.filter(
        (item) => item.destination.type === "new_project" && item.destination.name === name,
      ),
      isNew: true,
    })
  }
  if (inboxItems.length > 0) {
    const inboxName = projects.find((project) => project.isDefault)?.name ?? "Inbox"
    groups.push({ key: "inbox", label: inboxName, items: inboxItems, isNew: false })
  }
  return groups
}

export function TaskPreview({
  items,
  projects,
  submitting,
  onItemChange,
  onDelete,
  onRenameGroup,
  onRejectGroup,
  onAddManual,
  onSubmit,
  onMoveToGroup,
}: {
  items: DraftItem[]
  projects: Project[]
  submitting: boolean
  onItemChange: (draftId: string, patch: Partial<DraftItem>) => void
  onDelete: (draftId: string) => void
  onRenameGroup: (from: string, to: string) => void
  onRejectGroup: (name: string) => void
  onAddManual: () => void
  onSubmit: () => void
  onMoveToGroup: (draftId: string, groupKey: string) => void
}) {
  const groups = buildPreviewGroups(items, projects)
  const proposedNames = [
    ...new Set(
      items.flatMap((item) =>
        item.destination.type === "new_project" ? [item.destination.name] : [],
      ),
    ),
  ]
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-3">
      {groups.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            No items to review yet. Propose from your dump or add one yourself.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={onAddManual}>
            <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
            Add item manually
          </Button>
        </div>
      ) : null}
      {groups.map((group) => (
        <section
          key={group.key}
          className={
            dragOverKey === group.key
              ? "flex flex-col gap-2 ring-2 ring-ring"
              : "flex flex-col gap-2"
          }
          onDragOver={(event) => {
            event.preventDefault()
            setDragOverKey(group.key)
          }}
          onDragLeave={() => {
            setDragOverKey((key) => (key === group.key ? null : key))
          }}
          onDrop={(event) => {
            event.preventDefault()
            setDragOverKey(null)
            onMoveToGroup(event.dataTransfer.getData("text/plain"), group.key)
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {group.isNew ? (
              <Input
                value={group.label}
                aria-label="New project name"
                onChange={(event) => onRenameGroup(group.label, event.target.value)}
                className="w-44"
              />
            ) : (
              <h3 className="text-xs font-semibold tracking-tight">{group.label}</h3>
            )}
            <Badge variant="secondary">{group.items.length}</Badge>
            {group.isNew ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onRejectGroup(group.label)}
              >
                <HugeiconsIcon icon={XIcon} aria-hidden="true" />
                Reject group
              </Button>
            ) : null}
          </div>
          {group.items.map((item) => (
            <TaskPreviewItem
              key={item.draft_id}
              item={item}
              projects={projects}
              proposedNames={proposedNames}
              onChange={(patch) => onItemChange(item.draft_id, patch)}
              onDelete={() => onDelete(item.draft_id)}
            />
          ))}
        </section>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onAddManual}>
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
          Add item
        </Button>
        <Button type="button" onClick={onSubmit} disabled={submitting || items.length === 0}>
          Add all ({items.length})
        </Button>
      </div>
    </div>
  )
}
