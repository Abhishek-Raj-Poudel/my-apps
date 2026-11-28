"use client"

import { useMemo } from "react"

import { Gantt } from "@/components/reui/gantt/gantt"
import { GanttNav } from "@/components/reui/gantt/gantt-nav"
import type {
  GanttEvent,
  GanttOccurrence,
  GanttProposedUpdate,
  GanttResource,
} from "@/components/reui/gantt/gantt-types"
import { GanttView } from "@/components/reui/gantt/gantt-view"
import { Frame, FramePanel } from "@/components/reui/frame"
import { Button } from "@/components/ui/button"
import {
  addDays,
  fromISO,
  toISO,
  PRIORITY_COLORS,
  isTaskDone,
  type Project,
  type BoardColumn,
  type Task,
  updateTask,
} from "@/lib/tasks"
import { useTodayISO } from "@/hooks/use-today-iso"

function statusProgress(status: string, columns: BoardColumn[]) {
  const index = columns.findIndex((column) => column.key === status)
  return index < 0 ? 0 : Math.round((index / Math.max(columns.length - 1, 1)) * 100)
}

function buildResource(task: Task): GanttResource {
  return {
    id: task.id,
    title: task.title,
    children: task.subtasks?.map((sub) => buildResource(sub)),
  }
}

function isOnDate(task: Task, iso: string) {
  if (task.hasDates === false) return false
  return task.start <= iso && (!task.due || task.due >= iso)
}

function isOverdue(task: Task, iso: string) {
  if (task.hasDates === false) return false
  return task.start < iso
}

function tierOf(task: Task, today: string) {
  const p1 = task.priority === 1
  const onToday = isOnDate(task, today)
  const overdue = isOverdue(task, today)
  if (overdue) return 0
  if (p1 && onToday) return 1
  if (onToday) return 2
  if (p1) return 3
  return 4
}

function sortTask(a: Task, b: Task, today: string, columns: BoardColumn[]) {
  const doneDiff = Number(isTaskDone(a, columns)) - Number(isTaskDone(b, columns))
  if (doneDiff !== 0) return doneDiff
  const tierDiff = tierOf(a, today) - tierOf(b, today)
  if (tierDiff !== 0) return tierDiff
  return a.priority - b.priority || a.start.localeCompare(b.start) || a.title.localeCompare(b.title)
}

function buildEvent(task: Task, columns: BoardColumn[], parentId?: string): GanttEvent[] {
  const events: GanttEvent[] =
    task.hasDates === false
      ? []
      : [
          {
            id: task.id,
            title: task.title,
            start: fromISO(task.start),
            end: addDays(fromISO(task.due ?? task.start), 1),
            allDay: true,
            resourceId: task.id,
            color: PRIORITY_COLORS[task.priority],
            progress: statusProgress(task.status, columns),
            data: { isSubtask: !!parentId, parentId, status: task.status },
            draggable: true,
            resizable: true,
          },
        ]
  if (task.subtasks) {
    for (const sub of task.subtasks) {
      events.push(...buildEvent(sub, columns, task.id))
    }
  }
  return events
}

interface TaskGanttProps {
  project: Project
  onEditTask: (taskId: string) => void
  onAddTask: () => void
}

function sortTasks(tasks: Task[], today: string, columns: BoardColumn[]): Task[] {
  return [...tasks]
    .sort((a, b) => sortTask(a, b, today, columns))
    .map((task) => ({
      ...task,
      subtasks: task.subtasks ? sortTasks(task.subtasks, today, columns) : task.subtasks,
    }))
}

export function TaskGantt({ project, onEditTask, onAddTask }: TaskGanttProps) {
  const today = useTodayISO()
  const ordered = useMemo(
    () => sortTasks(project.tasks, today, project.columns),
    [project.tasks, today, project.columns],
  )
  const hasDatedTasks = ordered.some((task) => task.hasDates === true)
  const events = useMemo<GanttEvent[]>(() => {
    const all: GanttEvent[] = []
    for (const task of ordered) {
      all.push(...buildEvent(task, project.columns))
    }
    return all
  }, [ordered, project.columns])

  const resources = useMemo<GanttResource[]>(
    () => ordered.map((task) => buildResource(task)),
    [ordered],
  )

  function handleEventUpdate(update: GanttProposedUpdate) {
    const start = toISO(update.start)
    const due = toISO(addDays(update.end, -1))
    updateTask(project.id, update.event.id, {
      start,
      due: due < start ? start : due,
      hasDates: true,
    })
    return true
  }

  function handleEventClick(occurrence: GanttOccurrence) {
    onEditTask(occurrence.event.id)
  }

  if (project.tasks.length === 0) {
    return (
      <Frame>
        <FramePanel className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">
            Nothing scheduled. Add a task to see it on the timeline.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onAddTask}>
            Add a task
          </Button>
        </FramePanel>
      </Frame>
    )
  }

  if (!hasDatedTasks) {
    return (
      <Frame>
        <FramePanel className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">
            No tasks have dates yet — add dates to see the timeline.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onAddTask}>
            Add a task
          </Button>
        </FramePanel>
      </Frame>
    )
  }

  return (
    <Frame className="overflow-hidden">
      <FramePanel className="p-0">
        <Gantt
          events={events}
          resources={resources}
          defaultScale="biweek"
          treePanel={{ width: 260 }}
          rowCheckboxes={false}
          dragCreate={false}
          onEventUpdate={handleEventUpdate}
          onEventClick={handleEventClick}
          interactions={{ drag: true, resize: true }}
          className="h-[420px] w-full"
        >
          <GanttNav />
          <GanttView />
        </Gantt>
      </FramePanel>
    </Frame>
  )
}
