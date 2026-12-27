"use client"

import { useEffect, useRef, useState, type KeyboardEvent, type FocusEvent } from "react"
import { format } from "date-fns"
import { AlertDialog } from "@base-ui/react/alert-dialog"
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  CheckIcon,
  XIcon,
  Delete01Icon,
  More01Icon,
  Copy01Icon,
  GitMergeConflictIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@repo/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  TaskDatePicker,
  TaskLabelBadges,
  TaskPriorityPicker,
  TaskProjectPicker,
} from "@/components/task-pickers"
import { toast } from "sonner"
import {
  COLUMNS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  collectLabels,
  doneColumnFor,
  formatDurationMinutes,
  formatDurationSeconds,
  isTaskDone,
  isTaskTimerRunning,
  parseDurationMinutes,
  parseQuick,
  taskTimeSpentSeconds,
  toggledStatusKey,
  type BoardColumn,
  type Project,
  type Task,
} from "@/lib/tasks"

function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 py-3">
      <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
      {children}
    </div>
  )
}

function TimeTracker({
  task,
  onUpdate,
}: {
  task: Task
  onUpdate: (patch: Partial<Omit<Task, "id">>) => void
}) {
  const running = isTaskTimerRunning(task)
  const [now, setNow] = useState(() => Date.now())
  const [estimateDraft, setEstimateDraft] = useState(() =>
    task.estimateMinutes ? formatDurationMinutes(task.estimateMinutes) : "",
  )
  const [estimateEditing, setEstimateEditing] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running, task.timerStartedAt])

  useEffect(() => {
    if (!estimateEditing) {
      setEstimateDraft(task.estimateMinutes ? formatDurationMinutes(task.estimateMinutes) : "")
    }
  }, [task.estimateMinutes, estimateEditing])

  const spentSeconds = taskTimeSpentSeconds(task, now)
  const estimateSeconds = (task.estimateMinutes ?? 0) * 60
  const remainingSeconds = estimateSeconds > 0 ? estimateSeconds - spentSeconds : null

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

  function resetTimer() {
    onUpdate({ timeSpentSeconds: 0, timerStartedAt: null })
  }

  function addMinutes(minutes: number) {
    onUpdate({ timeSpentSeconds: Math.max(0, Math.floor(task.timeSpentSeconds ?? 0) + minutes * 60) })
  }

  function commitEstimate() {
    setEstimateEditing(false)
    const trimmed = estimateDraft.trim()
    if (!trimmed) {
      onUpdate({ estimateMinutes: null })
      return
    }
    const minutes = parseDurationMinutes(trimmed)
    if (!minutes) {
      setEstimateDraft(task.estimateMinutes ? formatDurationMinutes(task.estimateMinutes) : "")
      return
    }
    onUpdate({ estimateMinutes: minutes })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm tabular-nums">
          {formatDurationSeconds(spentSeconds)}
          {running ? <span className="ml-1 text-primary">running</span> : null}
        </span>
        {estimateSeconds > 0 ? (
          <span className={`text-xs tabular-nums ${remainingSeconds !== null && remainingSeconds < 0 ? "text-destructive" : "text-muted-foreground"}`}>
            {remainingSeconds !== null && remainingSeconds < 0
              ? `${formatDurationMinutes(Math.ceil(Math.abs(remainingSeconds) / 60))} over`
              : `${formatDurationMinutes(Math.ceil((remainingSeconds ?? 0) / 60))} left`}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {running ? (
          <Button type="button" size="sm" variant="outline" onClick={pauseTimer}>
            Pause
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={startTimer}>
            Start
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={() => addMinutes(15)}>
          +15m
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => addMinutes(30)}>
          +30m
        </Button>
        {(spentSeconds > 0 || running) && (
          <Button type="button" size="sm" variant="ghost" onClick={resetTimer}>
            Reset
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Estimate</span>
        {estimateEditing ? (
          <Input
            autoFocus
            value={estimateDraft}
            onChange={(event) => setEstimateDraft(event.target.value)}
            onBlur={commitEstimate}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
              if (event.key === "Escape") {
                event.preventDefault()
                setEstimateEditing(false)
                setEstimateDraft(task.estimateMinutes ? formatDurationMinutes(task.estimateMinutes) : "")
              }
            }}
            placeholder="30m, 2h"
            aria-label="Time estimate"
            className="h-8 w-28"
          />
        ) : (
          <button
            type="button"
            className="text-sm text-muted-foreground hover:text-foreground"
            onClick={() => setEstimateEditing(true)}
          >
            {task.estimateMinutes ? formatDurationMinutes(task.estimateMinutes) : "Add estimate"}
          </button>
        )}
      </div>
    </div>
  )
}

function SubtaskList({
  task,
  project,
  onUpdate,
}: {
  task: Task
  project: Project
  onUpdate: (taskId: string, patch: Partial<Omit<Task, "id">>) => void
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const subtasks = task.subtasks ?? []
  const completeCount = subtasks.filter((subtask) => isTaskDone(subtask, project.columns)).length

  function changeSubtask(subtask: Task, patch: Partial<Omit<Task, "id">>) {
    onUpdate(subtask.id, patch)
  }

  function addSubtask() {
    const parsed = parseQuick(draft, project.columns)
    if (!parsed.title.trim()) return
    const next: Task = {
      id: crypto.randomUUID(),
      title: parsed.title.trim(),
      description: parsed.description ?? "",
      status: parsed.status,
      priority: parsed.priority,
      labels: parsed.labels ?? [],
      start: parsed.start || task.start,
      due: parsed.due ?? task.due,
      hasDates: parsed.hasDates ?? true,
      estimateMinutes: parsed.estimateMinutes ?? null,
      timeSpentSeconds: 0,
      timerStartedAt: null,
      subtasks: [],
    }
    onUpdate(task.id, { subtasks: [...subtasks, next] })
    setDraft("")
    inputRef.current?.focus()
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="font-heading text-sm font-semibold tracking-tight">Sub-tasks</h2>
        <span
          className="text-xs text-muted-foreground"
          aria-label={`${completeCount} of ${subtasks.length} complete`}
        >
          {completeCount}/{subtasks.length}
        </span>
        <HugeiconsIcon
          icon={GitMergeConflictIcon}
          aria-hidden="true"
          className="ml-auto text-muted-foreground"
        />
      </div>
      <div className="flex flex-col gap-1">
        {subtasks.map((subtask) => (
          <SubtaskRow
            key={subtask.id}
            task={subtask}
            columns={project.columns}
            onUpdate={(patch) => changeSubtask(subtask, patch)}
            onDelete={() =>
              onUpdate(task.id, { subtasks: subtasks.filter((item) => item.id !== subtask.id) })
            }
          />
        ))}
      </div>
      {adding ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            addSubtask()
          }}
        >
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" className="text-muted-foreground" />
          <Input
            ref={inputRef}
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation()
                setAdding(false)
                setDraft("")
              }
            }}
            placeholder="Add sub-task"
            aria-label="New sub-task"
            className="border-0 px-0 shadow-none focus-visible:ring-0"
          />
          <Button
            type="submit"
            size="icon-sm"
            variant="ghost"
            disabled={!draft.trim()}
            aria-label="Add sub-task"
          >
            <HugeiconsIcon icon={CheckIcon} aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="w-fit justify-start text-muted-foreground"
          onClick={() => setAdding(true)}
        >
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" /> Add sub-task
        </Button>
      )}
    </section>
  )
}

function SubtaskRow({
  task,
  columns,
  onUpdate,
  onDelete,
}: {
  task: Task
  columns: BoardColumn[]
  onUpdate: (patch: Partial<Omit<Task, "id">>) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(task.title)
  const cancelEdit = useRef(false)
  const complete = isTaskDone(task, columns)
  return (
    <div className="group flex items-center gap-2 border-b py-2 last:border-0">
      <Button
        type="button"
        size="icon-sm"
        variant="outline"
        aria-label={complete ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
        aria-pressed={complete}
        onClick={() => onUpdate({ status: toggledStatusKey(task.status, columns) })}
        className="rounded-full"
      >
        {complete && <HugeiconsIcon icon={CheckIcon} aria-hidden="true" />}
      </Button>
      {editing ? (
        <Input
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => {
            setEditing(false)
            if (cancelEdit.current) {
              cancelEdit.current = false
              return
            }
            if (title.trim() && title.trim() !== task.title) onUpdate({ title: title.trim() })
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
            if (event.key === "Escape") {
              event.preventDefault()
              event.stopPropagation()
              cancelEdit.current = true
              setTitle(task.title)
              setEditing(false)
            }
          }}
          aria-label="Sub-task title"
          className="h-auto flex-1 border-0 px-0 shadow-none focus-visible:ring-0"
        />
      ) : (
        <button
          type="button"
          className={`min-w-0 flex-1 truncate text-left text-sm hover:text-foreground ${complete ? "text-muted-foreground line-through" : ""}`}
          onClick={() => setEditing(true)}
        >
          {task.title}
        </button>
      )}
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        aria-label={`Delete ${task.title}`}
        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
        onClick={onDelete}
      >
        <HugeiconsIcon icon={XIcon} aria-hidden="true" />
      </Button>
    </div>
  )
}

export interface EditTaskDialogProps {
  task: Task | null
  taskId: string
  taskIds: string[]
  projects: Project[]
  projectId?: string
  onClose: () => void
  onNavigate: (taskId: string) => void
  onUpdate: (taskId: string, patch: Partial<Omit<Task, "id">>) => void
  onMoveProject: (targetProjectId: string) => void
  onDuplicate: () => void
  onDelete: () => void
}

export function TaskDetailSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[min(900px,calc(100dvh-2rem))] sm:w-[min(860px,calc(100vw-2rem))] sm:max-w-[860px] sm:squircle sm:[--r:var(--radius-xl)]"
      >
        <header className="flex shrink-0 items-center justify-end border-b px-4 py-3">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Close task details"
            onClick={onClose}
          >
            <HugeiconsIcon icon={XIcon} aria-hidden="true" />
          </Button>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="flex flex-col gap-6 p-5 sm:p-8">
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-28 w-full" />
          </div>
          <aside className="flex flex-col gap-6 border-t bg-muted/30 p-5 sm:border-l sm:border-t-0">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function EditTaskDialog({
  task,
  taskId,
  taskIds,
  projects,
  projectId,
  onClose,
  onNavigate,
  onUpdate,
  onMoveProject,
  onDuplicate,
  onDelete,
}: EditTaskDialogProps) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [titleEditing, setTitleEditing] = useState(false)
  const [titleDraft, setTitleDraft] = useState(task?.title ?? "")
  const [descriptionEditing, setDescriptionEditing] = useState(false)
  const [descriptionDraft, setDescriptionDraft] = useState(task?.description ?? "")
  const cancelTitle = useRef(false)
  const previousStatus = useRef<string | null>(null)
  const project = projects.find((item) => item.id === projectId)
  const columns = project?.columns ?? [...COLUMNS]
  const index = taskIds.indexOf(taskId)

  if (!task) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="flex h-[min(90dvh,56rem)] max-w-[min(860px,calc(100vw-2rem))] flex-col items-center justify-center">
          <DialogTitle>Task unavailable</DialogTitle>
          <p className="text-sm text-muted-foreground">This task was deleted or can’t be found.</p>
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogContent>
      </Dialog>
    )
  }

  const activeTask = task
  const dateRange =
    activeTask.hasDates !== false && (activeTask.start || activeTask.due)
      ? {
          from: activeTask.start ? new Date(`${activeTask.start}T00:00:00`) : undefined,
          to: activeTask.due ? new Date(`${activeTask.due}T00:00:00`) : undefined,
        }
      : undefined
  const completedColumn = doneColumnFor(columns)

  function setComplete(checked: boolean) {
    if (!completedColumn) return
    if (checked) {
      previousStatus.current = activeTask.status
      onUpdate(activeTask.id, { status: completedColumn.key })
    } else {
      onUpdate(activeTask.id, {
        status:
          previousStatus.current ??
          columns.find((column) => column.key !== completedColumn.key)?.key ??
          columns[0].key,
      })
      previousStatus.current = null
    }
  }

  function saveTitle() {
    setTitleEditing(false)
    if (cancelTitle.current) {
      cancelTitle.current = false
      return
    }
    const next = titleDraft.trim()
    if (next && next !== activeTask.title) onUpdate(activeTask.id, { title: next })
    else setTitleDraft(activeTask.title)
  }

  function onTitleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") event.currentTarget.blur()
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      cancelTitle.current = true
      setTitleDraft(activeTask.title)
      setTitleEditing(false)
    }
  }

  function onDescriptionBlur(event: FocusEvent<HTMLTextAreaElement>) {
    const next = event.currentTarget.value.trim()
    if (next !== (activeTask.description ?? "")) onUpdate(activeTask.id, { description: next })
    setDescriptionEditing(false)
  }

  function move(delta: number) {
    const next = taskIds[index + delta]
    if (next) onNavigate(next)
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          showCloseButton={false}
          aria-labelledby="task-detail-title"
          className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[min(900px,calc(100dvh-2rem))] sm:w-[min(860px,calc(100vw-2rem))] sm:max-w-[860px] sm:squircle sm:[--r:var(--radius-xl)]"
        >
          <DialogTitle id="task-detail-title" className="sr-only">
            {activeTask.title}
          </DialogTitle>
          <header className="flex shrink-0 items-center gap-2 border-b px-4 py-3">
            <TaskProjectPicker
              projects={projects}
              value={projectId ?? ""}
              onSelect={onMoveProject}
              className="max-w-48"
            />
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Previous task"
                disabled={index <= 0}
                onClick={() => move(-1)}
              >
                <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Next task"
                disabled={index < 0 || index >= taskIds.length - 1}
                onClick={() => move(1)}
              >
                <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="More task actions"
                    />
                  }
                >
                  <HugeiconsIcon icon={More01Icon} aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={onDuplicate}>Duplicate task</DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      void navigator.clipboard.writeText(window.location.href)
                      toast.success("Task link copied")
                    }}
                  >
                    <HugeiconsIcon icon={Copy01Icon} aria-hidden="true" />
                    Copy link
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {projects
                    .filter((item) => item.id !== projectId)
                    .map((item) => (
                      <DropdownMenuItem key={item.id} onClick={() => onMoveProject(item.id)}>
                        Move to {item.name}
                      </DropdownMenuItem>
                    ))}
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <HugeiconsIcon icon={Delete01Icon} aria-hidden="true" /> Delete task
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                autoFocus
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Close task details"
                onClick={onClose}
              >
                <HugeiconsIcon icon={XIcon} aria-hidden="true" />
              </Button>
            </div>
          </header>

          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto sm:grid-cols-[minmax(0,1fr)_17rem] sm:overflow-hidden">
            <main className="flex min-w-0 flex-col gap-8 p-5 sm:overflow-y-auto sm:p-8">
              <section className="flex items-start gap-3">
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className="mt-1 rounded-full"
                  style={{ borderColor: PRIORITY_COLORS[task.priority] }}
                  aria-label={
                    task.status === completedColumn?.key ? "Mark task incomplete" : "Complete task"
                  }
                  aria-pressed={task.status === completedColumn?.key}
                  onClick={() => setComplete(task.status !== completedColumn?.key)}
                >
                  {task.status === completedColumn?.key && (
                    <HugeiconsIcon icon={CheckIcon} aria-hidden="true" />
                  )}
                </Button>
                <div className="min-w-0 flex-1">
                  {titleEditing ? (
                    <Input
                      autoFocus
                      value={titleDraft}
                      maxLength={200}
                      onChange={(event) => setTitleDraft(event.target.value)}
                      onBlur={saveTitle}
                      onKeyDown={onTitleKeyDown}
                      aria-label="Task title"
                      className="h-auto border-0 px-0 py-0 text-xl font-semibold shadow-none focus-visible:ring-0 sm:text-2xl"
                    />
                  ) : (
                    <button
                      type="button"
                      className="w-full text-left text-xl font-semibold tracking-tight hover:text-muted-foreground sm:text-2xl"
                      onClick={() => setTitleEditing(true)}
                    >
                      {task.title}
                    </button>
                  )}
                  {descriptionEditing ? (
                    <textarea
                      autoFocus
                      value={descriptionDraft}
                      onChange={(event) => setDescriptionDraft(event.target.value)}
                      onBlur={onDescriptionBlur}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault()
                          event.stopPropagation()
                          event.currentTarget.value = activeTask.description ?? ""
                          setDescriptionDraft(activeTask.description ?? "")
                          event.currentTarget.blur()
                        }
                      }}
                      aria-label="Task description"
                      rows={1}
                      onInput={(event) => {
                        event.currentTarget.style.height = "auto"
                        event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`
                      }}
                      className="mt-3 min-h-8 w-full resize-none overflow-hidden bg-transparent text-sm text-muted-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  ) : (
                    <button
                      type="button"
                      className="mt-3 block w-full text-left text-sm text-muted-foreground hover:text-foreground"
                      onClick={() => setDescriptionEditing(true)}
                    >
                      {descriptionDraft || "Description"}
                    </button>
                  )}
                </div>
              </section>

              <SubtaskList
                task={task}
                project={
                  project ?? {
                    id: "",
                    name: "",
                    isDefault: true,
                    archived: false,
                    columns,
                    tasks: [],
                  }
                }
                onUpdate={onUpdate}
              />
            </main>

            <aside className="flex flex-col border-t bg-muted/30 px-5 py-3 sm:overflow-y-auto sm:border-t-0 sm:border-l sm:px-4">
              <PropertyRow label="Project">
                <TaskProjectPicker
                  projects={projects}
                  value={projectId ?? ""}
                  onSelect={onMoveProject}
                  className="w-full justify-start"
                />
              </PropertyRow>
              <Separator />
              <PropertyRow label="Column">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button type="button" variant="ghost" className="w-full justify-start" />
                    }
                  >
                    <span
                      className={`size-2 rounded-full ${task.status === "done" ? "bg-success" : task.status === "doing" ? "bg-primary" : "bg-muted-foreground"}`}
                      aria-hidden="true"
                    />
                    {columns.find((column) => column.key === task.status)?.label ?? task.status}
                    <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" className="ml-auto" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuRadioGroup
                      value={task.status}
                      onValueChange={(status) => onUpdate(task.id, { status })}
                    >
                      {columns.map((column) => (
                        <DropdownMenuRadioItem key={column.key} value={column.key}>
                          {column.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </PropertyRow>
              <Separator />
              <PropertyRow label="Dates">
                <TaskDatePicker
                  mode="range"
                  value={dateRange}
                  onSelect={(range) => {
                    if (!range?.from) return
                    const start = format(range.from, "yyyy-MM-dd")
                    const due = range.to ? format(range.to, "yyyy-MM-dd") : null
                    onUpdate(activeTask.id, { start, due, hasDates: true })
                  }}
                  onClear={() =>
                    onUpdate(activeTask.id, {
                      start: format(new Date(), "yyyy-MM-dd"),
                      due: null,
                      hasDates: false,
                    })
                  }
                />
              </PropertyRow>
              <Separator />
              <PropertyRow label="Priority">
                <TaskPriorityPicker
                  value={task.priority}
                  onSelect={(priority) => onUpdate(task.id, { priority })}
                />
                <span className="sr-only">{PRIORITY_LABELS[task.priority]}</span>
              </PropertyRow>
              <Separator />
              <PropertyRow label="Time">
                <TimeTracker task={task} onUpdate={(patch) => onUpdate(task.id, patch)} />
              </PropertyRow>
              <Separator />
              <PropertyRow label="Labels">
                <TaskLabelBadges
                  labels={task.labels ?? []}
                  options={collectLabels(projects.flatMap((project) => project.tasks))}
                  onChange={(labels) => onUpdate(task.id, { labels })}
                />
              </PropertyRow>
            </aside>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          {/* The confirmation backdrop covers the viewport to block interaction until deletion is confirmed. */}
          <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 supports-backdrop-filter:backdrop-blur-xs" />
          <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 bg-popover p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none sm:max-w-md">
            <div className="flex flex-col gap-2">
              <AlertDialog.Title className="font-heading font-medium">
                Delete this task?
              </AlertDialog.Title>
              <AlertDialog.Description className="text-muted-foreground">
                This task and its subtasks will be removed.
              </AlertDialog.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Close render={<Button type="button" variant="outline" />}>
                Cancel
              </AlertDialog.Close>
              <Button type="button" variant="destructive" onClick={onDelete}>
                Delete task
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  )
}
