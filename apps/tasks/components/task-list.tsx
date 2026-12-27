"use client"

import { useEffect, useState } from "react"
import { AlertDialog } from "@base-ui/react/alert-dialog"
import {
  ArrowDown01Icon,
  Calendar01Icon,
  CheckIcon,
  Delete01Icon,
  Flag01Icon,
  Folder01Icon,
  PencilEdit01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/components/reui/badge"
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@repo/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
} from "@/components/reui/kanban"
import { Calendar } from "@repo/ui/calendar"
import {
  formatDateRangeLabel,
  PRIORITY_FILL_COLORS,
  QUADRANTS,
  URGENCY_TIER_COLORS,
  getQuadrant,
  patchForQuadrant,
  urgencyFor,
  type QuadrantKey,
} from "@/lib/task-row-utils"
import {
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  addDays,
  collectLabels,
  compareTasks,
  flattenTasks,
  formatDurationMinutes,
  formatDurationSeconds,
  fromISO,
  isTaskDone,
  isTaskTimerRunning,
  sortTaskTree,
  taskTimeSpentSeconds,
  toISO,
  todayISO,
  toggledStatusKey,
  type BoardColumn,
  type Task,
  type TaskSortKey,
} from "@/lib/tasks"

/** Days from today until the end of the current week (Saturday). */
function weekEndOffset() {
  const today = new Date()
  return (6 - today.getDay() + 7) % 7
}

function TimeMenu({
  task,
  onUpdate,
}: {
  task: Task
  onUpdate: (patch: Partial<Omit<Task, "id">>) => void
}) {
  const running = isTaskTimerRunning(task)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running, task.timerStartedAt])

  const spentSeconds = taskTimeSpentSeconds(task, now)
  const estimateSeconds = (task.estimateMinutes ?? 0) * 60
  const hasTime = (task.estimateMinutes ?? 0) > 0 || spentSeconds > 0 || running

  function startTimer() {
    if (isTaskTimerRunning(task)) return
    onUpdate({ timerStartedAt: new Date().toISOString() })
  }
  function pauseTimer() {
    if (!task.timerStartedAt) return
    const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(task.timerStartedAt)) / 1000))
    onUpdate({
      timeSpentSeconds: Math.max(0, Math.floor(task.timeSpentSeconds ?? 0)) + elapsed,
      timerStartedAt: null,
    })
  }
  function addMinutes(minutes: number) {
    onUpdate({ timeSpentSeconds: Math.max(0, Math.floor(task.timeSpentSeconds ?? 0) + minutes * 60) })
  }
  function resetTimer() {
    onUpdate({ timeSpentSeconds: 0, timerStartedAt: null })
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs tabular-nums ${
              running ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"
            }`}
            aria-label="Time tracking"
            title={
              task.estimateMinutes
                ? `${formatDurationMinutes(Math.max(0, Math.round(spentSeconds / 60)))} logged / ${formatDurationMinutes(task.estimateMinutes)} estimated`
                : `${formatDurationMinutes(Math.max(0, Math.round(spentSeconds / 60)))} logged`
            }
          />
        }
      >
        <span aria-hidden="true">{running ? "●" : "◷"}</span>
        <span>
          {formatDurationSeconds(spentSeconds)}
          {task.estimateMinutes ? ` / ${formatDurationMinutes(task.estimateMinutes)}` : ""}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium tabular-nums">{formatDurationSeconds(spentSeconds)}</span>
            {estimateSeconds > 0 ? (
              <span className={`text-xs tabular-nums ${spentSeconds > estimateSeconds ? "text-destructive" : "text-muted-foreground"}`}>
                {spentSeconds > estimateSeconds
                  ? `${formatDurationMinutes(Math.ceil((spentSeconds - estimateSeconds) / 60))} over`
                  : `${formatDurationMinutes(Math.ceil((estimateSeconds - spentSeconds) / 60))} left`}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {running ? (
              <Button type="button" size="sm" variant="outline" onClick={pauseTimer}>Pause</Button>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={startTimer}>Start</Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => addMinutes(15)}>+15m</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => addMinutes(30)}>+30m</Button>
            {(spentSeconds > 0 || running) && (
              <Button type="button" size="sm" variant="ghost" onClick={resetTimer}>Reset</Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {task.estimateMinutes ? `Estimate: ${formatDurationMinutes(task.estimateMinutes)}` : "No estimate set"}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function DateMenu({
  task,
  onUpdate,
}: {
  task: Task
  onUpdate: (patch: Partial<Omit<Task, "id">>) => void
}) {
  const today = new Date()
  const label = formatDateRangeLabel(task.start, task.due, today)
  const urgencyColor = URGENCY_TIER_COLORS[urgencyFor(task.due ?? task.start, today)]

  function setISO(date: Date, clear = false) {
    const iso = clear ? null : toISO(date)
    onUpdate({
      start: iso ?? todayISO(),
      due: iso,
      hasDates: iso !== null,
    })
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-foreground"
            style={{
              borderColor: urgencyColor,
              backgroundColor: `color-mix(in srgb, ${urgencyColor} 16%, transparent)`,
            }}
            aria-label={`Dates: ${label}`}
          >
            <HugeiconsIcon icon={Calendar01Icon} aria-hidden="true" className="size-3" />
            <span>{label}</span>
          </button>
        }
      />
      <PopoverContent align="start" className="w-auto p-0">
        <div className="flex flex-col">
          <button
            type="button"
            className="px-3 py-2 text-left text-sm hover:bg-accent"
            onClick={() => setISO(today)}
          >
            Today
          </button>
          <button
            type="button"
            className="px-3 py-2 text-left text-sm hover:bg-accent"
            onClick={() => setISO(addDays(today, 1))}
          >
            Tomorrow
          </button>
          <button
            type="button"
            className="px-3 py-2 text-left text-sm hover:bg-accent"
            onClick={() => setISO(addDays(today, 7))}
          >
            Next week
          </button>
          <div className="h-px bg-border" />
          <Calendar
            mode="range"
            selected={{
              from: task.start ? fromISO(task.start) : undefined,
              to: task.due ? fromISO(task.due) : undefined,
            }}
            onSelect={(range) => {
              if (!range?.from) {
                setISO(today, true)
                return
              }
              const start = toISO(range.from)
              const due = range.to ? toISO(range.to) : null
              onUpdate({ start, due, hasDates: true })
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

function LabelMenu({
  label,
  labels,
  options,
  onChange,
}: {
  label: string
  labels: string[]
  options: string[]
  onChange: (labels: string[]) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-foreground"
            aria-label={`Edit label ${label}`}
          />
        }
      >
        <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" className="size-3" />
        <span>{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {options.map((choice) => (
            <DropdownMenuCheckboxItem
              key={choice}
              checked={labels.includes(choice)}
              closeOnClick={false}
              onCheckedChange={(checked) =>
                onChange(checked ? [...labels, choice] : labels.filter((item) => item !== choice))
              }
            >
              {choice}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ProjectMenu({
  projectName,
  projects,
  value,
  onMove,
}: {
  projectName: string
  projects: { id: string; name: string }[]
  value: string
  onMove: (projectId: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="flex items-center gap-1 hover:text-foreground text-sm"
            aria-label={`Project: ${projectName}`}
          />
        }
      >
        <span aria-hidden="true">#</span>
        <span>{projectName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Move to project</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={value} onValueChange={onMove}>
            {projects.map((project) => (
              <DropdownMenuRadioItem key={project.id} value={project.id}>
                <HugeiconsIcon
                  icon={Folder01Icon}
                  aria-hidden="true"
                  className="size-3 mr-2 text-muted-foreground"
                />
                {project.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TaskActionsMenu({
  task,
  columns,
  labelOptions,
  projects,
  currentProjectId,
  onMoveProject,
  onUpdate,
  onEdit,
  onRequestDelete,
}: {
  task: Task
  columns: BoardColumn[]
  labelOptions: string[]
  projects: { id: string; name: string }[]
  currentProjectId?: string
  onMoveProject?: (projectId: string) => void
  onUpdate: (patch: Partial<Omit<Task, "id">>) => void
  onEdit: () => void
  onRequestDelete?: () => void
}) {
  const [dateDialogOpen, setDateDialogOpen] = useState(false)
  const labels = task.labels ?? []
  const labelChoices = [...new Set([...labelOptions, ...labels])].sort((a, b) => a.localeCompare(b))

  function setDue(date: Date | null) {
    const iso = date ? toISO(date) : null
    onUpdate({ start: iso ?? todayISO(), due: iso, hasDates: iso !== null })
  }

  return (
    <>
      <ContextMenuContent>
        <ContextMenuItem onClick={onEdit}>
          <HugeiconsIcon icon={PencilEdit01Icon} aria-hidden="true" />
          Edit task
        </ContextMenuItem>
        {columns.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <HugeiconsIcon icon={CheckIcon} aria-hidden="true" />
              Status
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="min-w-40">
              <ContextMenuRadioGroup
                value={task.status}
                onValueChange={(status) => onUpdate({ status })}
              >
                {columns.map((column) => (
                  <ContextMenuRadioItem key={column.key} value={column.key}>
                    {column.label}
                  </ContextMenuRadioItem>
                ))}
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <HugeiconsIcon icon={Calendar01Icon} aria-hidden="true" />
            Date
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-40">
            <ContextMenuItem onClick={() => setDue(new Date())}>Today</ContextMenuItem>
            <ContextMenuItem onClick={() => setDue(addDays(new Date(), 1))}>
              Tomorrow
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setDue(addDays(new Date(), 7))}>
              Next week
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setDue(addDays(new Date(), weekEndOffset()))}>
              Week end
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setDateDialogOpen(true)}>Pick a date…</ContextMenuItem>
            {task.due && (
              <>
                <ContextMenuSeparator />
                <ContextMenuItem onClick={() => setDue(null)}>Clear date</ContextMenuItem>
              </>
            )}
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <HugeiconsIcon icon={Flag01Icon} aria-hidden="true" />
            Priority
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-36">
            <ContextMenuRadioGroup
              value={String(task.priority)}
              onValueChange={(next) => onUpdate({ priority: Number(next) as Task["priority"] })}
            >
              {([1, 2, 3, 4] as Task["priority"][]).map((priority) => (
                <ContextMenuRadioItem key={priority} value={String(priority)}>
                  <span
                    className="size-2.5 mr-2 rounded-full"
                    style={{ backgroundColor: PRIORITY_COLORS[priority] }}
                    aria-hidden="true"
                  />
                  {PRIORITY_LABELS[priority]}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
            Labels
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-40">
            {labelChoices.length > 0 ? (
              labelChoices.map((choice) => (
                <ContextMenuCheckboxItem
                  key={choice}
                  checked={labels.includes(choice)}
                  closeOnClick={false}
                  onCheckedChange={(checked) =>
                    onUpdate({
                      labels: checked
                        ? [...labels, choice]
                        : labels.filter((label) => label !== choice),
                    })
                  }
                >
                  {choice}
                </ContextMenuCheckboxItem>
              ))
            ) : (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">No labels yet.</div>
            )}
          </ContextMenuSubContent>
        </ContextMenuSub>
        {onMoveProject && projects.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
              Move to project
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="min-w-40">
              <ContextMenuRadioGroup value={currentProjectId} onValueChange={onMoveProject}>
                {projects.map((project) => (
                  <ContextMenuRadioItem key={project.id} value={project.id}>
                    {project.name}
                  </ContextMenuRadioItem>
                ))}
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        {onRequestDelete && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onClick={onRequestDelete}>
              <HugeiconsIcon icon={Delete01Icon} aria-hidden="true" />
              Delete task
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
      <Dialog open={dateDialogOpen} onOpenChange={setDateDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pick a date</DialogTitle>
            <DialogDescription>Set the due date for &quot;{task.title}&quot;.</DialogDescription>
          </DialogHeader>
          <Calendar
            mode="single"
            selected={task.due ? fromISO(task.due) : undefined}
            onSelect={(date) => {
              if (!date) return
              setDue(date)
              setDateDialogOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

function TaskRow({
  task,
  done,
  columns,
  taskIds,
  labelOptions,
  project,
  projects,
  onMoveProject,
  currentProjectId,
  onUpdate,
  onEdit,
  onDelete,
  className,
}: {
  task: Task
  done: boolean
  columns: BoardColumn[]
  taskIds: string[]
  labelOptions: string[]
  project?: { id: string; name: string }
  projects: { id: string; name: string }[]
  onMoveProject?: (projectId: string) => void
  currentProjectId?: string
  onUpdate: (taskId: string, patch: Partial<Omit<Task, "id">>) => void
  onEdit: (taskId: string, taskIds: string[]) => void
  onDelete?: (taskId: string) => void
  className?: string
}) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const toggleComplete = () => {
    if (columns.length === 0) return
    onUpdate(task.id, { status: toggledStatusKey(task.status, columns) })
  }
  const labels = task.labels ?? []
  const shownLabels = labels.slice(0, 2)
  const overflow = labels.length - shownLabels.length
  const choices = [...new Set([...labelOptions, ...labels])].sort((a, b) => a.localeCompare(b))
  const checkboxColor = PRIORITY_FILL_COLORS[task.priority] ?? PRIORITY_FILL_COLORS[4]

  const row = (
    <>
      <button
        type="button"
        aria-label={done ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
        onClick={toggleComplete}
        className="flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{
          borderColor: checkboxColor,
          backgroundColor: done ? checkboxColor : "transparent",
        }}
      >
        {done && (
          <HugeiconsIcon
            icon={CheckIcon}
            className="size-3"
            style={{ color: task.priority === 3 ? "#1a1a1a" : "#ffffff" }}
            aria-hidden="true"
          />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          className={`min-w-0 grow basis-40 truncate text-left font-medium text-[15px] hover:underline ${done ? "line-through text-muted-foreground" : ""}`}
          onClick={() => onEdit(task.id, taskIds)}
        >
          {task.title}
        </button>
        {task.hasDates !== false && (task.start || task.due) && (
          <DateMenu task={task} onUpdate={(patch) => onUpdate(task.id, patch)} />
        )}
        {!done && project && projects.length > 0 && onMoveProject ? (
          <ProjectMenu
            projectName={project.name}
            projects={projects}
            value={project.id}
            onMove={onMoveProject}
          />
        ) : !done && project ? (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <span aria-hidden="true">#</span>
            {project.name}
          </span>
        ) : null}
        {!done &&
          shownLabels.map((label) => (
            <LabelMenu
              key={label}
              label={label}
              labels={labels}
              options={choices}
              onChange={(next) => onUpdate(task.id, { labels: next })}
            />
          ))}
        {!done && overflow > 0 && (
          <span className="text-xs text-muted-foreground">+{overflow}</span>
        )}
        {(task.estimateMinutes || (task.timeSpentSeconds ?? 0) > 0 || isTaskTimerRunning(task)) && (
          <TimeMenu task={task} onUpdate={(patch) => onUpdate(task.id, patch)} />
        )}
      </div>
    </>
  )

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <div
              className={
                className
                  ? `group flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2 hover:bg-accent/40 select-none ${className}`
                  : "group flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2 hover:bg-accent/40 select-none"
              }
            />
          }
        >
          {row}
        </ContextMenuTrigger>
        <TaskActionsMenu
          task={task}
          columns={columns}
          labelOptions={labelOptions}
          projects={projects}
          currentProjectId={currentProjectId ?? project?.id}
          onMoveProject={onMoveProject}
          onUpdate={(patch) => onUpdate(task.id, patch)}
          onEdit={() => onEdit(task.id, taskIds)}
          onRequestDelete={onDelete ? () => setDeleteOpen(true) : undefined}
        />
      </ContextMenu>
      {onDelete && (
        <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialog.Portal>
            {/* AlertDialog owns this full-screen backdrop. */}
            <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 supports-backdrop-filter:backdrop-blur-xs" />
            <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 squircle [--r:var(--radius-xl)] bg-popover p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none sm:max-w-md">
              <div className="flex flex-col gap-2">
                <AlertDialog.Title className="font-heading leading-none font-medium">
                  Delete this task?
                </AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-muted-foreground">
                  This task and its subtasks will be removed.
                </AlertDialog.Description>
              </div>
              <div className="flex justify-end gap-3">
                <AlertDialog.Close render={<Button type="button" variant="outline" />}>
                  Cancel
                </AlertDialog.Close>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    onDelete(task.id)
                    setDeleteOpen(false)
                  }}
                >
                  Delete task
                </Button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
    </>
  )
}

interface TaskTreeNode {
  task: Task
  children: TaskTreeNode[]
}

/** Rebuild a tree from rows that carry their original depth. */
function buildTaskTree(items: { task: Task; depth: number }[]): TaskTreeNode[] {
  const roots: TaskTreeNode[] = []
  const stack: TaskTreeNode[] = []
  for (const { task, depth } of items) {
    const node: TaskTreeNode = { task, children: [] }
    while (stack.length > depth) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(node)
    else roots.push(node)
    stack.push(node)
  }
  return roots
}

function TaskTreeItem({
  node,
  depth,
  renderRow,
}: {
  node: TaskTreeNode
  depth: number
  renderRow: (task: Task) => React.ReactNode
}) {
  const hasSubtasks = node.children.length > 0
  const depthColor =
    depth === 0
      ? ""
      : depth === 1
        ? "text-sky-700 dark:text-sky-300"
        : "text-violet-700 dark:text-violet-300"
  return (
    <Collapsible defaultOpen className="flex flex-col gap-1">
      <div className="flex min-w-0 items-center gap-1">
        {hasSubtasks ? (
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Toggle subtasks for ${node.task.title}`}
                className="text-muted-foreground [&[data-panel-open]>svg]:rotate-180"
              />
            }
          >
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              aria-hidden="true"
              className="transition-transform"
            />
          </CollapsibleTrigger>
        ) : (
          <span className="w-6 shrink-0" aria-hidden="true" />
        )}
        <div className={`min-w-0 flex-1 ${depthColor}`}>{renderRow(node.task)}</div>
      </div>
      {hasSubtasks && (
        <CollapsibleContent className="pl-4">
          <div className="flex flex-col gap-1">
            {node.children.map((child) => (
              <TaskTreeItem
                key={child.task.id}
                node={child}
                depth={depth + 1}
                renderRow={renderRow}
              />
            ))}
          </div>
        </CollapsibleContent>
      )}
    </Collapsible>
  )
}

interface TaskListProps {
  /** Task tree to flatten, nest and render. */
  tasks?: Task[]
  getColumns: (task: Task) => BoardColumn[]
  onUpdate: (taskId: string, patch: Partial<Omit<Task, "id">>) => void
  onEdit: (taskId: string, taskIds: string[]) => void
  onDelete?: (taskId: string) => void
  onAddTask: () => void
  /** Sort order for the rendered task tree: due, priority or label. */
  sortKey?: TaskSortKey
  /** Present in the Today view: show each task's project and allow moving it. */
  projectLabels?: {
    get: (task: Task) => { id: string; name: string } | undefined
    list: { id: string; name: string }[]
    onMove: (taskId: string, projectId: string) => void
  }
  /** Move targets for views that don't render project labels (project list). */
  moveTargets?: {
    projects: { id: string; name: string }[]
    currentId: (task: Task) => string | undefined
    onMove: (taskId: string, projectId: string) => void
  }
}

export function TaskList({
  tasks,
  getColumns,
  onUpdate,
  onEdit,
  onDelete,
  onAddTask,
  sortKey,
  projectLabels,
  moveTargets,
}: TaskListProps) {
  const displayItems = flattenTasks(sortTaskTree(tasks ?? [], sortKey ?? "due"))
  const taskIds = displayItems.map((item) => item.task.id)
  const labelOptions = collectLabels(tasks ?? [])
  const activeItems = displayItems.filter(({ task }) => !isTaskDone(task, getColumns(task)))
  const completedItems = displayItems.filter(({ task }) => isTaskDone(task, getColumns(task)))
  const projects = projectLabels?.list ?? moveTargets?.projects ?? []

  const renderTaskRow = (task: Task, done: boolean, className?: string) => (
    <TaskRow
      task={task}
      done={done}
      columns={getColumns(task)}
      taskIds={taskIds}
      labelOptions={labelOptions}
      project={projectLabels?.get(task)}
      projects={projects}
      onMoveProject={
        projectLabels
          ? (projectId) => projectLabels.onMove(task.id, projectId)
          : moveTargets
            ? (projectId) => moveTargets.onMove(task.id, projectId)
            : undefined
      }
      currentProjectId={moveTargets?.currentId(task)}
      onUpdate={onUpdate}
      onEdit={onEdit}
      onDelete={onDelete}
      className={className}
    />
  )

  const renderRows = (items: typeof displayItems, done: boolean) =>
    buildTaskTree(items).map((node) => (
      <TaskTreeItem
        key={node.task.id}
        node={node}
        depth={0}
        renderRow={(task) => renderTaskRow(task, done)}
      />
    ))

  if (displayItems.length === 0) {
    return (
      <Frame spacing="default" className="mx-auto w-full max-w-4xl">
        <FramePanel className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">No tasks yet.</p>
          <Button type="button" variant="outline" size="sm" onClick={onAddTask}>
            Add task
          </Button>
        </FramePanel>
      </Frame>
    )
  }

  const today = new Date()
  const openByQuadrant: Record<QuadrantKey, { task: Task; depth: number }[]> = {
    "do-first": [],
    schedule: [],
    "quick-wins": [],
    later: [],
  }
  for (const item of activeItems) {
    const key = getQuadrant(item.task, today)
    openByQuadrant[key].push(item)
  }

  const quadrantNodes: Record<QuadrantKey, ReturnType<typeof buildTaskTree>> = {
    "do-first": [],
    schedule: [],
    "quick-wins": [],
    later: [],
  }
  const quadrantColumns: Record<QuadrantKey, Task[]> = {
    "do-first": [],
    schedule: [],
    "quick-wins": [],
    later: [],
  }
  for (const quadrant of QUADRANTS) {
    const sorted = [...openByQuadrant[quadrant.key]].sort((a, b) => compareTasks(a.task, b.task))
    const nodes = buildTaskTree(sorted)
    quadrantNodes[quadrant.key] = nodes
    quadrantColumns[quadrant.key] = nodes.map((node) => node.task)
  }

  return (
    <div className="mx-auto container w-[90%] flex flex-col gap-4">
      {activeItems.length > 0 && (
        <Kanban
          value={quadrantColumns}
          onValueChange={() => {}}
          onMove={({ event, activeContainer, overContainer }) => {
            if (activeContainer === overContainer) return
            const movedTaskId = String(event.active.id)
            const movedTask = activeItems.find((item) => item.task.id === movedTaskId)?.task
            if (!movedTask) return
            onUpdate(movedTaskId, patchForQuadrant(movedTask, overContainer as QuadrantKey, today))
          }}
          getItemValue={(task) => task.id}
        >
          <KanbanBoard className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {QUADRANTS.map((quadrant) => {
              const items = openByQuadrant[quadrant.key]
              const nodes = quadrantNodes[quadrant.key]
              return (
                <KanbanColumn key={quadrant.key} value={quadrant.key}>
                  <Card className="h-full gap-0 [--r:9.6px] px-4 py-4 shadow-none">
                    <header className="flex items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <h2 className="text-sm font-medium">{quadrant.name}</h2>
                        <p className="text-xs text-muted-foreground">{quadrant.subtitle}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">{items.length}</span>
                    </header>
                    <KanbanColumnContent
                      value={quadrant.key}
                      className="mt-3 flex min-h-16 flex-col"
                    >
                      {nodes.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          Nothing here
                        </p>
                      ) : (
                        nodes.map((node, index) => (
                          <KanbanItem key={node.task.id} value={node.task.id}>
                            <KanbanItemHandle>
                              <TaskTreeItem
                                node={node}
                                depth={0}
                                renderRow={(task) =>
                                  renderTaskRow(
                                    task,
                                    false,
                                    node.children.length > 0
                                      ? undefined
                                      : index === 0
                                        ? undefined
                                        : "border-b border-border",
                                  )
                                }
                              />
                            </KanbanItemHandle>
                          </KanbanItem>
                        ))
                      )}
                    </KanbanColumnContent>
                  </Card>
                </KanbanColumn>
              )
            })}
          </KanbanBoard>
          <KanbanOverlay className="bg-muted/10 rounded-md border-2 border-dashed" />
        </Kanban>
      )}

      {completedItems.length > 0 && (
        <Collapsible>
          <Frame spacing="default" className="w-full p-0 rounded-none lg:rounded-xl border-none">
            <FrameHeader className="flex flex-row items-center gap-2">
              <FrameTitle>Completed</FrameTitle>
              <Badge variant="outline" className="ml-auto">
                {completedItems.length}
              </Badge>
              <CollapsibleTrigger
                render={
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Toggle completed tasks"
                    className="text-muted-foreground [&[data-panel-open]>svg]:rotate-180"
                  />
                }
              >
                <HugeiconsIcon
                  icon={ArrowDown01Icon}
                  aria-hidden="true"
                  className="transition-transform"
                />
              </CollapsibleTrigger>
            </FrameHeader>
            <CollapsibleContent>
              <FramePanel className="flex flex-col gap-2 rounded-none lg:rounded-xl border-none">
                {renderRows(completedItems, true)}
              </FramePanel>
            </CollapsibleContent>
          </Frame>
        </Collapsible>
      )}
    </div>
  )
}
