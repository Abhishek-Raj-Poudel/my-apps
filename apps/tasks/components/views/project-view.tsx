"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import {
  Add01Icon,
  ArrowDown01Icon,
  Csv01Icon,
  File02Icon,
  More01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { BrainDumpDialog } from "@/components/ai/brain-dump-dialog"
import { useReportDialog } from "@/components/issue-reports/issue-report-dialog"
import { TaskBoard } from "@/components/task-board"
import { EditTaskDialog, TaskDetailSkeleton } from "@/components/task-dialog"
import { TaskGantt } from "@/components/task-gantt"
import { TaskList } from "@/components/task-list"
import { AddTaskDialog } from "@/components/add-task-dialog"
import { exportProjectCsv, exportProjectMarkdown } from "@/lib/export-tasks"
import { CsvImportDialog } from "@/components/csv-import-dialog"
import { Button } from "@repo/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  addBoardColumn,
  deleteTask,
  duplicateTask,
  getProjects,
  moveTask,
  removeBoardColumn,
  reorderBoardColumns,
  loadProjectsFromSupabase,
  reloadProjectsFromSupabase,
  updateTask,
  useProjects,
  useSyncStatus,
  loadLocalTestProjects,
  retryPendingWrites,
  type Task,
  type TaskSortKey,
} from "@/lib/tasks"
import { MobileAddTaskButton } from "@/components/app/mobile-dock"

const PROJECT_VIEWS = [
  { key: "list", label: "List" },
  { key: "board", label: "Timeline & Board" },
] as const

// Sort preference is view-only: keep it in localStorage per project, never in
// the task snapshot. useSyncExternalStore keeps it SSR-safe without an effect.
const sortListeners = new Set<() => void>()
const sortCache = new Map<string, TaskSortKey>()

function sortSnapshot(projectId: string): TaskSortKey {
  if (typeof window === "undefined") return "due"
  let cached = sortCache.get(projectId)
  if (cached === undefined) {
    const stored = window.localStorage.getItem(`tasks.sort.${projectId}`)
    cached = stored === "priority" || stored === "label" ? stored : "due"
    sortCache.set(projectId, cached)
  }
  return cached
}

function subscribeSort(listener: () => void) {
  sortListeners.add(listener)
  return () => sortListeners.delete(listener)
}

function setSortPreference(projectId: string, key: TaskSortKey) {
  sortCache.set(projectId, key)
  if (typeof window !== "undefined") window.localStorage.setItem(`tasks.sort.${projectId}`, key)
  for (const listener of sortListeners) listener()
}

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

export function ProjectView({
  userId,
  testMode,
  projectId,
}: {
  userId: string
  testMode: boolean
  projectId: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const editingTaskId = searchParams.get("task")
  const projects = useProjects()
  const syncStatus = useSyncStatus()
  const [cloudLoading, setCloudLoading] = useState(!testMode && getProjects().length === 0)
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [projectView, setProjectView] = useState<(typeof PROJECT_VIEWS)[number]["key"]>("list")
  const sortKey = useSyncExternalStore(
    subscribeSort,
    () => sortSnapshot(projectId),
    () => "due" as TaskSortKey,
  )
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const { openReport } = useReportDialog()
  const [brainDumpOpen, setBrainDumpOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" && window.innerWidth < 768)
  const [navigationTaskIds, setNavigationTaskIds] = useState<string[]>([])
  const openedFromApp = useRef(false)

  useEffect(() => {
    function onResize() {
      setIsMobile(window.innerWidth < 768)
    }
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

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

  const activeProject = projects.find((p) => p.id === projectId)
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
  if (!activeProject)
    return (
      <div className="grid min-h-[40vh] place-items-center p-4">
        <div className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">This project does not exist.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => router.push("/today")}>
            Go to Today
          </Button>
        </div>
      </div>
    )

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-4 pb-24 pt-4 lg:gap-6 lg:px-6 lg:py-6 lg:pb-6">
        <div className="flex items-center justify-between px-4 lg:px-0">
          <h1 className="text-sm font-medium">{activeProject.name}</h1>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button type="button" size="sm" variant="outline" aria-label="Project actions">
                  <HugeiconsIcon icon={More01Icon} aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setBrainDumpOpen(true)}>
                <HugeiconsIcon icon={SparklesIcon} aria-hidden="true" />
                Brain dump
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => exportProjectCsv(activeProject)}>
                Export CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportProjectMarkdown(activeProject)}>
                Export Markdown
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setImportOpen(true)}>Import CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="hidden flex-wrap items-center gap-2 px-4 lg:flex lg:px-0">
          <Button type="button" size="sm" onClick={() => setAddTaskOpen(true)}>
            <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
            Add task
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button type="button" size="sm" variant="ghost" aria-label="Sort tasks">
                  <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
                  Sort: {sortKey === "due" ? "Due" : sortKey === "priority" ? "Priority" : "Label"}
                </Button>
              }
            />
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value={sortKey}
                onValueChange={(value) => setSortPreference(projectId, value as TaskSortKey)}
              >
                <DropdownMenuRadioItem value="due">Due</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="priority">Priority</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="label">Label</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <div role="group" aria-label="Project view" className="ml-auto flex items-center gap-1">
            {PROJECT_VIEWS.map((view) => (
              <Button
                key={view.key}
                type="button"
                size="sm"
                variant={projectView === view.key ? "secondary" : "ghost"}
                aria-pressed={projectView === view.key}
                onClick={() => setProjectView(view.key)}
              >
                {view.label}
              </Button>
            ))}
          </div>
        </div>
        {projectView === "list" || isMobile ? (
          <TaskList
            tasks={activeProject.tasks}
            sortKey={sortKey}
            getColumns={() => activeProject.columns}
            onUpdate={(taskId, patch) => updateTask(activeProject.id, taskId, patch)}
            onEdit={openTask}
            onDelete={(taskId) => deleteTask(activeProject.id, taskId)}
            moveTargets={{
              projects: projects.map((item) => ({ id: item.id, name: item.name })),
              currentId: () => activeProject.id,
              onMove: (taskId, pid) => moveTask(activeProject.id, pid, taskId),
            }}
            onAddTask={() => setAddTaskOpen(true)}
          />
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <h2 className="font-heading text-sm font-semibold tracking-tight">Timeline</h2>
              <TaskGantt
                project={activeProject}
                onEditTask={(taskId) =>
                  openTask(
                    taskId,
                    activeProject.tasks.map((t) => t.id),
                  )
                }
                onAddTask={() => setAddTaskOpen(true)}
              />
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="font-heading text-sm font-semibold tracking-tight">Board</h2>
              <TaskBoard
                tasks={activeProject.tasks}
                columns={activeProject.columns}
                onColumnsChange={(keys) => reorderBoardColumns(activeProject.id, keys)}
                onAddColumn={(label) => addBoardColumn(activeProject.id, label)}
                onRemoveColumn={(key) => removeBoardColumn(activeProject.id, key)}
                onChange={(tasks) => {
                  for (const task of tasks) {
                    const ct = activeProject.tasks.find((c) => c.id === task.id)
                    if (ct && ct.status !== task.status)
                      updateTask(activeProject.id, task.id, { status: task.status })
                  }
                }}
                onLabelsChange={(taskId, labels) =>
                  updateTask(activeProject.id, taskId, { labels })
                }
                onEdit={openTask}
                onDelete={(taskId) => deleteTask(activeProject.id, taskId)}
              />
            </section>
          </>
        )}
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
        key={activeProject.id}
        open={addTaskOpen}
        onOpenChange={setAddTaskOpen}
        projects={projects}
        defaultProjectId={activeProject.id}
        onProjectCreated={(pid) => router.push("/projects/" + pid)}
        onTaskOpen={(project, taskId) =>
          router.push(
            `${project.isDefault ? "/inbox" : "/projects/" + encodeURIComponent(project.id)}?task=${encodeURIComponent(taskId)}`,
          )
        }
      />
      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onProjectCreated={(pid) => router.push("/projects/" + pid)}
      />
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="border-0">
          <DialogHeader>
            <DialogTitle>Export {activeProject.name}</DialogTitle>
            <DialogDescription>Download this project as CSV or Markdown.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-5">
            <button
              className="flex flex-col justify-center items-center gap-2 h-fit border-2 p-5 rounded-xl"
              onClick={() => {
                exportProjectCsv(activeProject)
                setExportOpen(false)
              }}
            >
              <HugeiconsIcon icon={Csv01Icon} aria-hidden="true" className="size-8" />
              Sheet (.CSV)
            </button>
            <button
              className="flex flex-col justify-center items-center gap-2 h-fit border-2 p-5 rounded-xl"
              onClick={() => {
                exportProjectMarkdown(activeProject)
                setExportOpen(false)
              }}
            >
              <HugeiconsIcon icon={File02Icon} aria-hidden="true" className="size-8" />
              Markdown (.md)
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <BrainDumpDialog
        open={brainDumpOpen}
        onOpenChange={setBrainDumpOpen}
        contextProjectId={activeProject.id}
      />
      <MobileAddTaskButton
        onAdd={() => setAddTaskOpen(true)}
        onExport={() => setExportOpen(true)}
        onImport={() => setImportOpen(true)}
        onBrainDump={() => setBrainDumpOpen(true)}
        onReport={openReport}
      />
    </>
  )
}
