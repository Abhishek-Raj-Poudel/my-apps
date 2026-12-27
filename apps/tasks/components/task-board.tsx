"use client"

import type { ComponentProps } from "react"
import { useState, type SubmitEvent } from "react"
import {
  XIcon,
  DragDropVerticalIcon,
  GitMergeConflictIcon,
  Edit01Icon,
  Add01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AlertDialog } from "@base-ui/react/alert-dialog"

import { Badge } from "@/components/reui/badge"
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame"
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnHandle,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
} from "@/components/reui/kanban"
import { PriorityBadge } from "@/components/priority-badge"
import { Button } from "@repo/ui/button"
import { Input } from "@/components/ui/input"
import { formatDue, isTaskDone, todayISO, type BoardColumn, type Task } from "@/lib/tasks"
import { cn } from "@/lib/utils"

function toColumns(tasks: Task[], boardColumns: BoardColumn[]): Record<string, Task[]> {
  const columns: Record<string, Task[]> = {}
  for (const column of boardColumns) columns[column.key] = []
  for (const task of tasks) {
    if (columns[task.status]) columns[task.status].push(task)
  }
  return columns
}

function TaskCard({
  task,
  taskIds,
  boardColumns,
  onEdit,
  onDelete,
  ...props
}: {
  task: Task
  taskIds: string[]
  boardColumns: BoardColumn[]
  onEdit: (taskId: string, taskIds: string[]) => void
  onDelete: (taskId: string) => void
} & Omit<ComponentProps<typeof KanbanItem>, "value" | "children">) {
  const due = formatDue(task.due)
  const range =
    task.hasDates === false
      ? ""
      : task.due && task.due !== task.start
        ? `${formatDue(task.start)} → ${due}`
        : formatDue(task.start)
  const overdue = task.due !== null && !isTaskDone(task, boardColumns) && task.due < todayISO()
  const shownLabels = [...(task.labels ?? [])].sort((a, b) => a.localeCompare(b))

  return (
    <KanbanItem value={task.id} {...props}>
      <KanbanItemHandle>
        <Frame variant="ghost" spacing="xs" className="p-0">
          <FramePanel className="p-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "min-w-0 break-words text-sm font-medium",
                      isTaskDone(task, boardColumns) && "text-muted-foreground line-through",
                    )}
                  >
                    {task.title}
                  </span>
                  {task.subtasks && task.subtasks.length > 0 && (
                    <HugeiconsIcon
                      icon={GitMergeConflictIcon}
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Edit ${task.title}`}
                    className="text-muted-foreground"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => onEdit(task.id, taskIds)}
                  >
                    <HugeiconsIcon icon={Edit01Icon} aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Delete ${task.title}`}
                    className="text-muted-foreground hover:text-destructive"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => onDelete(task.id)}
                  >
                    <HugeiconsIcon icon={XIcon} aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {task.priority !== 4 && <PriorityBadge priority={task.priority} />}
                  {shownLabels.map((label) => (
                    <Badge key={label} variant="outline" radius="full">
                      {label}
                    </Badge>
                  ))}
                  {task.subtasks && task.subtasks.length > 0 ? (
                    <Badge variant="outline" className="gap-1 text-xs">
                      <HugeiconsIcon icon={GitMergeConflictIcon} className="size-3" />
                      {task.subtasks.length}
                    </Badge>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "text-xs text-muted-foreground tabular-nums",
                    overdue && "text-destructive",
                  )}
                >
                  {range}
                </span>
              </div>
            </div>
          </FramePanel>
        </Frame>
      </KanbanItemHandle>
    </KanbanItem>
  )
}

interface TaskBoardProps {
  tasks: Task[]
  columns: BoardColumn[]
  onChange: (tasks: Task[]) => void
  onColumnsChange: (keys: string[]) => void
  onAddColumn: (label: string) => void
  onRemoveColumn: (key: string) => void
  onEdit: (taskId: string, taskIds: string[]) => void
  onDelete: (taskId: string) => void
  onLabelsChange: (taskId: string, labels: string[]) => void
}

export function TaskBoard({
  tasks,
  columns: boardColumns,
  onChange,
  onColumnsChange,
  onAddColumn,
  onRemoveColumn,
  onEdit,
  onDelete,
}: TaskBoardProps) {
  const [newColumn, setNewColumn] = useState("")
  const [columnToRemove, setColumnToRemove] = useState<BoardColumn | null>(null)
  const columns = toColumns(tasks, boardColumns)
  const removalIndex = boardColumns.findIndex((column) => column.key === columnToRemove?.key)
  const removalTarget = boardColumns[removalIndex + 1] ?? boardColumns[removalIndex - 1]

  function handleAddColumn(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const label = newColumn.trim()
    if (!label) return
    onAddColumn(label)
    setNewColumn("")
  }

  function handleValueChange(next: Record<string, Task[]>) {
    onColumnsChange(Object.keys(next))
  }

  return (
    <div className="flex w-full min-w-0 flex-row items-start gap-3">
      <Kanban
        value={columns}
        onValueChange={handleValueChange}
        onMove={({ event, activeContainer, overContainer }) => {
          if (activeContainer === overContainer) return

          const movedTaskId = String(event.active.id)
          onChange(
            tasks.map((task) =>
              task.id === movedTaskId ? { ...task, status: overContainer as Task["status"] } : task,
            ),
          )
        }}
        getItemValue={(task) => task.id}
        className="min-w-0 flex-1"
      >
        <KanbanBoard className="flex w-full min-w-0 flex-row flex-nowrap items-start gap-3 overflow-x-auto pb-1">
          {boardColumns.map((column) => (
            <KanbanColumn
              key={column.key}
              value={column.key}
              className="w-[280px] min-w-[280px] shrink-0"
            >
              <Frame spacing="sm" className="h-full">
                <FrameHeader className="flex flex-row items-center gap-2">
                  <KanbanColumnHandle
                    render={
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Move ${column.label} column`}
                      />
                    }
                  >
                    <HugeiconsIcon icon={DragDropVerticalIcon} aria-hidden="true" />
                  </KanbanColumnHandle>
                  <FrameTitle>{column.label}</FrameTitle>
                  <Badge variant="outline" className="ml-auto">
                    {columns[column.key].length}
                  </Badge>
                  {boardColumns.length > 1 && (
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Remove ${column.label} column`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => setColumnToRemove(column)}
                    >
                      <HugeiconsIcon icon={XIcon} aria-hidden="true" />
                    </Button>
                  )}
                </FrameHeader>
                <KanbanColumnContent value={column.key} className="flex flex-col gap-2">
                  {(columns[column.key] ?? []).map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      taskIds={(columns[column.key] ?? []).map((item) => item.id)}
                      boardColumns={boardColumns}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  ))}
                </KanbanColumnContent>
              </Frame>
            </KanbanColumn>
          ))}
        </KanbanBoard>
        <KanbanOverlay className="bg-muted/10 rounded-md border-2 border-dashed" />
      </Kanban>
      {/* The add-column control sits next to the columns row, as its own
          column slot beside the horizontally scrolling board. */}
      <form
        onSubmit={handleAddColumn}
        className="flex w-[280px] shrink-0 flex-col items-center gap-2"
      >
        <Input
          value={newColumn}
          onChange={(event) => setNewColumn(event.target.value)}
          placeholder="New column name"
          aria-label="New column name"
          maxLength={40}
        />
        <Button type="submit" variant="outline" className="w-full" disabled={!newColumn.trim()}>
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
          Add column
        </Button>
      </form>
      {/* {tasks.length === 0 && ( */}
      {/*   <Frame> */}
      {/*     <FramePanel className="flex min-h-40 flex-col items-center justify-center gap-3 text-center"> */}
      {/*       <p className="text-sm text-muted-foreground">No tasks yet. Add one to get started.</p> */}
      {/*       <Button type="button" variant="outline" size="sm" onClick={onAddTask}> */}
      {/*         Add a task */}
      {/*       </Button> */}
      {/*     </FramePanel> */}
      {/*   </Frame> */}
      {/* )} */}
      <AlertDialog.Root
        open={columnToRemove !== null}
        onOpenChange={(open) => {
          if (!open) setColumnToRemove(null)
        }}
      >
        <AlertDialog.Portal>
          {/* The alert dialog backdrop covers the viewport and blocks page interaction. */}
          {/* AlertDialog.Backdrop is the installed overlay primitive; fixed inset positions its backdrop. */}
          <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 supports-backdrop-filter:backdrop-blur-xs" />
          <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 squircle [--r:var(--radius-xl)] bg-popover p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none sm:max-w-md">
            <div className="flex flex-col gap-2">
              <AlertDialog.Title className="font-heading leading-none font-medium">
                Remove {columnToRemove?.label}?
              </AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted-foreground">
                Tasks in this column will move to {removalTarget?.label}. You can’t undo this
                action.
              </AlertDialog.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Close render={<Button type="button" variant="outline" />}>
                Cancel
              </AlertDialog.Close>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  if (columnToRemove) onRemoveColumn(columnToRemove.key)
                  setColumnToRemove(null)
                }}
              >
                Remove column
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  )
}
