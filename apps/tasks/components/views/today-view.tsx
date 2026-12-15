"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { TaskList } from "@/components/task-list"
import { EditTaskDialog, TaskDetailSkeleton } from "@/components/task-dialog"
import { AddTaskDialog } from "@/components/add-task-dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@repo/ui/button"
import {
  deleteTask,
  duplicateTask,
  getProjects,
  moveTask,
  loadProjectsFromSupabase,
  reloadProjectsFromSupabase,
  updateTask,
  useProjects,
  useSyncStatus,
  loadLocalTestProjects,
  getTodayTasks,
  getTodayTaskTree,
  retryPendingWrites,
  flattenTasks,
  isTaskDone,
  type Task,
} from "@/lib/tasks"
import { MobileAddTaskButton } from "@/components/app/mobile-dock"
import { useTodayISO } from "@/hooks/use-today-iso"

function reportDroppedWrites() {
  if (typeof window === "undefined") return
  const raw = window.sessionStorage.getItem("tasks.dropped-writes")
  if (!raw) return
  try {
    const labels = JSON.parse(raw) as string[]
    if (labels.length > 0) {
      window.sessionStorage.removeItem("tasks.dropped-writes")
      toast.error(
        "Your unsaved changes were not saved because a project changed on another device: " +
          labels.join(", ") +
          ". Reloaded the cloud version.",
      )
    }
  } catch {}
}

export function TodayView({ userId, testMode = false }: { userId: string; testMode?: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const editingTaskId = searchParams.get("task")
  const projects = useProjects()
  const syncStatus = useSyncStatus()
  const [cloudLoading, setCloudLoading] = useState(!testMode && getProjects().length === 0)
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [navigationTaskIds, setNavigationTaskIds] = useState<string[]>([])
  const openedFromApp = useRef(false)

  const refreshCloud = useCallback(async () => {
    if (testMode) return
    try {
      await loadProjectsFromSupabase(userId)
      setCloudError(null)
      reportDroppedWrites()
    } catch (error) {
      setCloudError(error instanceof Error ? error.message : "Could not load your projects.")
    } finally {
      setCloudLoading(false)
    }
  }, [testMode, userId])

  useEffect(() => {
    if (testMode) {
      loadLocalTestProjects()
      return
    }
    let current = true
    void reloadProjectsFromSupabase(userId)
      .then(() => {
        if (!current) return
        setCloudError(null)
        setCloudLoading(false)
        reportDroppedWrites()
      })
      .catch((error: unknown) => {
        if (!current) return
        if (getProjects().length === 0) {
          setCloudError(error instanceof Error ? error.message : "Could not load your projects.")
        }
        setCloudLoading(false)
      })
    return () => {
      current = false
    }
  }, [testMode, userId])

  useEffect(() => {
    if (!syncStatus.error) {
      toast.dismiss("sync-error")
      return
    }
    toast.error(syncStatus.error, {
      id: "sync-error",
      duration: Infinity,
      action: {
        label: "Retry",
        onClick: () => {
          if (syncStatus.conflict) void refreshCloud()
          else retryPendingWrites(userId)
        },
      },
    })
  }, [syncStatus.error, syncStatus.conflict, refreshCloud, userId])

  const updateTaskUrl = useCallback(
    (taskId: string, replace = false) => {
      const params = new URLSearchParams(window.location.search)
      params.set("task", taskId)
      const url = pathname + "?" + params.toString()
      if (replace) router.replace(url, { scroll: false })
      else router.push(url, { scroll: false })
    },
    [pathname, router],
  )
  const openTask = useCallback(
    (taskId: string, taskIds: string[] = []) => {
      openedFromApp.current = true
      setNavigationTaskIds(taskIds)
      updateTaskUrl(taskId)
    },
    [updateTaskUrl],
  )
  const closeTask = useCallback(() => {
    if (openedFromApp.current) {
      openedFromApp.current = false
      router.back()
      return
    }
    const params = new URLSearchParams(window.location.search)
    params.delete("task")
    router.replace(pathname + (params.size ? "?" + params.toString() : ""), { scroll: false })
  }, [pathname, router])
  const navigateTask = useCallback((taskId: string) => updateTaskUrl(taskId, true), [updateTaskUrl])

  const today = useTodayISO()
  const todayTasks = getTodayTasks(projects, today)
  const todayTaskTree = getTodayTaskTree(projects, today)
  // TEMPORARY CATCH: active tasks excluded by Today's date filter (e.g. undated
  // P3 tasks) are passed to the matrix as catchTasks so they are never lost.
  const shownTaskIds = new Set(flattenTasks(todayTaskTree).map((item) => item.task.id))
  const projectByTaskId = new Map<string, (typeof projects)[number]>()
  for (const project of projects) {
    for (const { task } of flattenTasks(project.tasks)) projectByTaskId.set(task.id, project)
  }
  const caughtTasks = projects.flatMap((project) =>
    flattenTasks(project.tasks)
      .filter((item) => !isTaskDone(item.task, project.columns) && !shownTaskIds.has(item.task.id))
      .map((item) => item.task),
  )
  const { task: editingTask, project: editingProject } = useMemo(() => {
    function findTask(
      tasks: Task[],
      id: string,
      parent: Task | null = null,
    ): { task: Task | null; parent: Task | null } {
      for (const task of tasks) {
        if (task.id === id) return { task, parent }
        const found = findTask(task.subtasks ?? [], id, task)
        if (found.task) return found
      }
      return { task: null, parent: null }
    }
    for (const project of projects) {
      const found = findTask(project.tasks, editingTaskId ?? "")
      if (found.task) return { task: found.task, project }
    }
    return { task: null, project: null }
  }, [editingTaskId, projects])

  if (cloudLoading && projects.length === 0)
    return (
      <>
        <div className="p-4 lg:p-6">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-6 h-48 w-full" />
        </div>
        {editingTaskId && <TaskDetailSkeleton onClose={closeTask} />}
      </>
    )
  if (cloudError)
    return (
      <div className="grid min-h-[40vh] place-items-center p-4">
        <div className="flex max-w-sm flex-col items-center gap-3 text-center">
          <h1 className="font-heading text-sm font-semibold tracking-tight">
            Couldn’t load projects
          </h1>
          <p className="text-sm text-muted-foreground">{cloudError}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCloudLoading(true)
              void refreshCloud()
            }}
          >
            Retry
          </Button>
        </div>
      </div>
    )

  const defaultProject = projects.find((p) => p.isDefault)
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-4 pb-24 pt-4 lg:gap-6 lg:px-6 lg:py-6 lg:pb-6">
        <div className="px-4 lg:px-0">
          <h1 className="text-sm font-medium">Today</h1>
          <p className="text-xs text-muted-foreground mt-1">{todayTasks.length} due</p>
        </div>
        <TaskList
          tasks={todayTaskTree}
          catchTasks={caughtTasks}
          getColumns={(task) => projectByTaskId.get(task.id)?.columns ?? []}
          projectLabels={{
            get: (task) => {
              const project = projectByTaskId.get(task.id)
              return project ? { id: project.id, name: project.name } : undefined
            },
            list: projects.map((project) => ({ id: project.id, name: project.name })),
            onMove: (taskId, projectId) => {
              const currentProjectId = projectByTaskId.get(taskId)?.id
              if (currentProjectId) moveTask(currentProjectId, projectId, taskId)
            },
          }}
          onUpdate={(taskId, patch) => {
            const projectId = projectByTaskId.get(taskId)?.id
            if (projectId) updateTask(projectId, taskId, patch)
          }}
          onEdit={openTask}
          onDelete={(taskId) => {
            const projectId = projectByTaskId.get(taskId)?.id
            if (projectId) deleteTask(projectId, taskId)
          }}
          onAddTask={() => setAddTaskOpen(true)}
        />
      </div>
      {editingTaskId && (
        <EditTaskDialog
          key={editingTaskId}
          task={editingTask}
          taskId={editingTaskId}
          taskIds={
            navigationTaskIds.length
              ? navigationTaskIds
              : [...(editingProject?.tasks.map((t) => t.id) ?? []), editingTaskId]
          }
          projects={projects}
          projectId={editingProject?.id}
          onClose={closeTask}
          onNavigate={navigateTask}
          onUpdate={(taskId, patch) => {
            if (editingProject) updateTask(editingProject.id, taskId, patch)
          }}
          onMoveProject={(targetProjectId) => {
            if (!editingProject) return
            moveTask(editingProject.id, targetProjectId, editingTaskId)
            setNavigationTaskIds([])
            openedFromApp.current = false
            router.push("/projects/" + targetProjectId)
          }}
          onDuplicate={() => {
            if (!editingProject) return
            const copyId = duplicateTask(editingProject.id, editingTaskId)
            if (copyId)
              openTask(
                copyId,
                editingProject.tasks.map((t) => t.id),
              )
          }}
          onDelete={() => {
            if (editingProject) deleteTask(editingProject.id, editingTaskId)
            closeTask()
          }}
        />
      )}
      <AddTaskDialog
        key={defaultProject?.id ?? "no-project"}
        open={addTaskOpen}
        onOpenChange={setAddTaskOpen}
        projects={projects}
        defaultProjectId={defaultProject?.id}
        onProjectCreated={(pid) => router.push("/projects/" + pid)}
      />
      <MobileAddTaskButton onAdd={() => setAddTaskOpen(true)} />
    </>
  )
}
