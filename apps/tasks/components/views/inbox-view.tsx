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
  retryPendingWrites,
  type Task,
} from "@/lib/tasks"
import { MobileAddTaskButton } from "@/components/app/mobile-dock"
import { useReportDialog } from "@/components/issue-reports/issue-report-dialog"
import { CsvImportDialog } from "@/components/csv-import-dialog"
import { exportProjectCsv, exportProjectMarkdown } from "@/lib/export-tasks"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Csv01Icon, File02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

function reportDroppedWrites() {
  if (typeof window === "undefined") return
  const raw = window.sessionStorage.getItem("tasks.dropped-writes")
  if (!raw) return
  try {
    const labels = JSON.parse(raw) as string[]
    if (labels.length > 0) {
      window.sessionStorage.removeItem("tasks.dropped-writes")
      toast.error(
        `Your unsaved changes were not saved because a project changed on another device: ${labels.join(", ")}. Reloaded the cloud version.`,
      )
    }
  } catch {}
}

export function InboxView({ userId, testMode = false }: { userId: string; testMode?: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const editingTaskId = searchParams.get("task")
  const projects = useProjects()
  const syncStatus = useSyncStatus()
  const [cloudLoading, setCloudLoading] = useState(!testMode && getProjects().length === 0)
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const { openReport } = useReportDialog()
  const [navigationTaskIds, setNavigationTaskIds] = useState<string[]>([])
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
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
      const url = `${pathname}?${params.toString()}`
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
    router.replace(`${pathname}${params.size ? `?${params.toString()}` : ""}`, { scroll: false })
  }, [pathname, router])
  const navigateTask = useCallback((taskId: string) => updateTaskUrl(taskId, true), [updateTaskUrl])

  const defaultProject = projects.find((p) => p.isDefault)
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
  if (!defaultProject)
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-center text-sm text-muted-foreground">
        No inbox project found.
      </div>
    )

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-4 pb-24 pt-4 lg:gap-6 lg:px-6 lg:py-6 lg:pb-6">
        <h1 className="px-4 text-sm font-medium lg:px-0">{defaultProject.name}</h1>
        <TaskList
          tasks={defaultProject.tasks}
          getColumns={() => defaultProject.columns}
          onUpdate={(taskId, patch) => updateTask(defaultProject.id, taskId, patch)}
          onEdit={openTask}
          onDelete={(taskId) => deleteTask(defaultProject.id, taskId)}
          moveTargets={{
            projects: projects.map((item) => ({ id: item.id, name: item.name })),
            currentId: () => defaultProject.id,
            onMove: (taskId, projectId) => moveTask(defaultProject.id, projectId, taskId),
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
            router.push(`/projects/${targetProjectId}`)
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
        key={defaultProject.id}
        open={addTaskOpen}
        onOpenChange={setAddTaskOpen}
        projects={projects}
        defaultProjectId={defaultProject.id}
        onProjectCreated={(pid) => router.push(`/projects/${pid}`)}
        onTaskOpen={(project, taskId) =>
          router.push(
            `${project.isDefault ? "/inbox" : "/projects/" + encodeURIComponent(project.id)}?task=${encodeURIComponent(taskId)}`,
          )
        }
      />
      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onProjectCreated={(pid) => router.push(`/projects/${pid}`)}
      />
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="border-0">
          <DialogHeader>
            <DialogTitle>Export {defaultProject.name}</DialogTitle>
            <DialogDescription>Download this project as CSV or Markdown.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-5">
            <button
              className="flex flex-col justify-center items-center gap-2 h-fit border-2 p-5 rounded-xl"
              onClick={() => {
                exportProjectCsv(defaultProject)
                setExportOpen(false)
              }}
            >
              <HugeiconsIcon icon={Csv01Icon} aria-hidden="true" className="size-8" />
              Sheet (.CSV)
            </button>
            <button
              className="flex flex-col justify-center items-center gap-2 h-fit border-2 p-5 rounded-xl"
              onClick={() => {
                exportProjectMarkdown(defaultProject)
                setExportOpen(false)
              }}
            >
              <HugeiconsIcon icon={File02Icon} aria-hidden="true" className="size-8" />
              Markdown (.md)
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <MobileAddTaskButton
        onAdd={() => setAddTaskOpen(true)}
        onExport={() => setExportOpen(true)}
        onImport={() => setImportOpen(true)}
        onReport={openReport}
      />
    </>
  )
}
