"use client"

import { useEffect, useLayoutEffect, useRef, useState, type SubmitEvent } from "react"
import { usePathname, useRouter } from "next/navigation"
import Link from "next/link"
import {
  Add01Icon,
  Calendar01Icon,
  Folder01Icon,
  Delete01Icon,
  More01Icon,
  PencilEdit01Icon,
  DragDropVerticalIcon,
  SparklesIcon,
  HistoryIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import { BrainDumpDialog } from "@/components/ai/brain-dump-dialog"
import { ReportMenuItem } from "@/components/issue-reports/issue-report-dialog"
import { InstallButton } from "@/components/install-button"
import { SignOutMenuItem } from "@/components/sign-out-button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Button } from "@repo/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { createClient } from "@/lib/supabase/client"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import {
  addProject,
  archiveProject,
  deleteProject,
  flattenTasks,
  formatDurationSeconds,
  hydrateProjectsFromCache,
  isTaskTimerRunning,
  loadLocalTestProjects,
  reloadProjectsFromSupabase,
  renameProject,
  reorderProjects,
  retryPendingWrites,
  subscribeToProjectChanges,
  taskTimeSpentSeconds,
  undo,
  redo,
  undoTo,
  updateTask,
  useProjects,
  getTodayTasks,
  useTaskHistory,
} from "@/lib/tasks"
import { useTodayISO } from "@/hooks/use-today-iso"
import { MobileDock } from "@/components/app/mobile-dock"
import { AddTaskDialog } from "@/components/add-task-dialog"
import { TaskSearchDialog } from "@/components/app/task-search-dialog"

function RunningTimerBanner({
  projects,
}: {
  projects: ReturnType<typeof useProjects>
}) {
  const router = useRouter()
  const [now, setNow] = useState(() => Date.now())
  const running = projects.flatMap((project) =>
    flattenTasks(project.tasks)
      .filter(({ task }) => isTaskTimerRunning(task))
      .map(({ task }) => ({ task, project })),
  )
  const active = running.sort((a, b) => {
    const aTime = Date.parse(a.task.timerStartedAt ?? "") || 0
    const bTime = Date.parse(b.task.timerStartedAt ?? "") || 0
    return bTime - aTime
  })[0]

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- active identity changes each render; id+timerStartedAt are the real triggers
  }, [active?.task.id, active?.task.timerStartedAt])

  if (!active) return null

  const { task, project } = active
  const elapsed = taskTimeSpentSeconds(task, now)

  function pause() {
    if (!task.timerStartedAt) return
    // eslint-disable-next-line react-hooks/purity -- event handler, not called during render
    const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(task.timerStartedAt)) / 1000))
    updateTask(project.id, task.id, {
      timeSpentSeconds: Math.max(0, Math.floor(task.timeSpentSeconds ?? 0)) + seconds,
      timerStartedAt: null,
    })
  }

  function openTask() {
    const path = project.isDefault ? "/inbox" : "/projects/" + encodeURIComponent(project.id)
    router.push(`${path}?task=${encodeURIComponent(task.id)}`)
  }

  return (
    <div className="sticky top-0 z-20 border-b bg-primary/5 px-4 py-2 backdrop-blur supports-backdrop-filter:bg-primary/5">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3">
        <span className="size-2 shrink-0 rounded-full bg-primary animate-pulse" aria-hidden="true" />
        <button
          type="button"
          onClick={openTask}
          className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline"
          title={task.title}
        >
          {task.title}
        </button>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatDurationSeconds(elapsed)}</span>
        <Button type="button" size="sm" variant="outline" onClick={pause}>
          Pause
        </Button>
      </div>
    </div>
  )
}

function SortableProjectItem({
  project,
  isActive,
  onEdit,
  onDelete,
  onArchive,
}: {
  project: { id: string; name: string }
  isActive: boolean
  onEdit: () => void
  onDelete: () => void
  onArchive: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: project.id,
  })
  return (
    <SidebarMenuItem
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-50" : ""}
    >
      <SidebarMenuButton
        isActive={isActive}
        aria-current={isActive ? "page" : undefined}
        render={<Link href={"/projects/" + project.id} />}
      >
        <HugeiconsIcon
          icon={DragDropVerticalIcon}
          className="cursor-grab group-data-[collapsible=icon]:hidden"
          {...attributes}
          {...listeners}
        />
        <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
        <span>{project.name}</span>
      </SidebarMenuButton>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<SidebarMenuAction type="button" aria-label={"Actions for " + project.name} />}
        >
          <HugeiconsIcon icon={More01Icon} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start">
          <DropdownMenuItem onClick={onEdit}>
            <HugeiconsIcon icon={PencilEdit01Icon} aria-hidden="true" />
            Edit project
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onArchive}>
            <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
            Archive project
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onClick={onDelete}>
            <HugeiconsIcon icon={Delete01Icon} aria-hidden="true" />
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}

export function AppShell({
  userId,
  testMode,
  children,
}: {
  userId: string
  testMode: boolean
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const projects = useProjects()
  const history = useTaskHistory()
  const [profileName, setProfileName] = useState(testMode ? "Test mode" : "Account")
  const [addProjectOpen, setAddProjectOpen] = useState(false)
  const [newProject, setNewProject] = useState("")
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [taskSearchOpen, setTaskSearchOpen] = useState(false)
  const [brainDumpOpen, setBrainDumpOpen] = useState(false)
  const [editProjectOpen, setEditProjectOpen] = useState(false)
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [projectNameDraft, setProjectNameDraft] = useState("")
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const projectId = pathname.startsWith("/projects/")
    ? decodeURIComponent(pathname.replace(/^\/projects\//, "").split("/")[0] ?? "")
    : null

  const defaultProject = projects.find((p) => p.isDefault)
  const regularProjects = projects.filter((p) => !p.isDefault && !p.archived)
  const today = useTodayISO()
  const todayTasks = getTodayTasks(projects, today)
  const projectBeingEdited = projects.find((p) => p.id === editingProjectId)

  useLayoutEffect(() => {
    if (testMode) return
    hydrateProjectsFromCache(userId)
  }, [testMode, userId])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        const target = event.target as HTMLElement | null
        if (target?.closest("input, textarea, select, [contenteditable='true']")) return
        event.preventDefault()
        setTaskSearchOpen(true)
        return
      }
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  useLayoutEffect(() => {
    if (testMode) return
    hydrateProjectsFromCache(userId)
  }, [testMode, userId])

  useEffect(() => {
    if (testMode) {
      loadLocalTestProjects()
      return
    }
    void reloadProjectsFromSupabase(userId)
    const unsubscribe = subscribeToProjectChanges(userId)
    function onOnline() {
      retryPendingWrites(userId)
    }
    window.addEventListener("online", onOnline)
    return () => {
      unsubscribe()
      window.removeEventListener("online", onOnline)
    }
  }, [testMode, userId])

  useLayoutEffect(() => {
    if (testMode) return
    hydrateProjectsFromCache(userId)
  }, [testMode, userId])

  useEffect(() => {
    if (testMode) return
    let current = true
    void createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!current || !data.user) return
        const metadata = data.user.user_metadata
        const metadataName = [metadata.full_name, metadata.name, metadata.given_name].find(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        )
        const emailName = data.user.email?.split("@")[0]
        setProfileName(metadataName?.trim() ?? emailName ?? "Account")
      })
    return () => {
      current = false
    }
  }, [testMode, userId])

  function handleAddProject(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = newProject.trim()
    if (!name) return
    const id = addProject(name)
    router.push("/projects/" + id)
    setNewProject("")
    setAddProjectOpen(false)
  }
  function requestDeleteProject(id: string, name: string) {
    if (projects.find((p) => p.id === id)?.isDefault) return
    setDeleteTarget({ id, name })
    setEditProjectOpen(false)
    setDeleteConfirmOpen(true)
  }
  function confirmDeleteProject() {
    if (!deleteTarget) return
    deleteProject(deleteTarget.id)
    if (projectId === deleteTarget.id) router.push("/today")
    setDeleteConfirmOpen(false)
    setDeleteTarget(null)
  }
  function handleArchiveProject(id: string) {
    archiveProject(id)
    if (projectId === id) router.push("/today")
  }
  function handleProjectDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = regularProjects.findIndex((p) => p.id === active.id)
    const newIndex = regularProjects.findIndex((p) => p.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    const reordered = [...regularProjects]
    const [moved] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, moved)
    reorderProjects(reordered.map((p) => p.id))
  }
  return (
    <SidebarProvider>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader>
          <div className="flex h-8 items-center px-2 font-heading text-sm font-semibold tracking-tight group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <span className="group-data-[collapsible=icon]:hidden">Tasks</span>
            <span className="hidden group-data-[collapsible=icon]:inline">T</span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton type="button" onClick={() => setTaskSearchOpen(true)}>
                    <HugeiconsIcon icon={Search01Icon} aria-hidden="true" />
                    <span>Search tasks</span>
                    <span className="ml-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                      ⌘K
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton type="button" onClick={() => setAddTaskOpen(true)}>
                    <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
                    <span>Add task</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton type="button" onClick={() => setBrainDumpOpen(true)}>
                    <HugeiconsIcon icon={SparklesIcon} aria-hidden="true" />
                    <span>Brain dump</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === "/today"}
                    aria-current={pathname === "/today" ? "page" : undefined}
                    render={<Link href="/today" />}
                  >
                    <HugeiconsIcon icon={Calendar01Icon} aria-hidden="true" />
                    <span>Today</span>
                  </SidebarMenuButton>
                  <SidebarMenuBadge>{todayTasks.length}</SidebarMenuBadge>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {defaultProject && (
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === "/inbox"}
                      aria-current={pathname === "/inbox" ? "page" : undefined}
                      render={<Link href="/inbox" />}
                    >
                      <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
                      <span>{defaultProject.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
          <SidebarGroup>
            <SidebarGroupLabel>Projects</SidebarGroupLabel>
            <SidebarGroupContent className="flex flex-col gap-2">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleProjectDragEnd}
              >
                <SortableContext
                  items={regularProjects.map((p) => p.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <SidebarMenu>
                    {regularProjects.map((project) => (
                      <SortableProjectItem
                        key={project.id}
                        project={project}
                        isActive={projectId === project.id}
                        onEdit={() => {
                          setEditingProjectId(project.id)
                          setProjectNameDraft(project.name)
                          setEditProjectOpen(true)
                        }}
                        onArchive={() => handleArchiveProject(project.id)}
                        onDelete={() => requestDeleteProject(project.id, project.name)}
                      />
                    ))}
                  </SidebarMenu>
                </SortableContext>
              </DndContext>
              {addProjectOpen ? (
                <form onSubmit={handleAddProject}>
                  <Input
                    ref={projectInputRef}
                    value={newProject}
                    onChange={(e) => setNewProject(e.target.value)}
                    placeholder="+ Add project"
                    aria-label="New project name"
                    autoComplete="off"
                    maxLength={60}
                    autoFocus
                    onBlur={() => setAddProjectOpen(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setAddProjectOpen(false)
                        projectInputRef.current?.blur()
                      }
                    }}
                  />
                </form>
              ) : (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      setAddProjectOpen(true)
                      setTimeout(() => projectInputRef.current?.focus(), 0)
                    }}
                  >
                    <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
                    <span>Add project</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel>History</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {history.entries.length === 0 ? (
                  <li className="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                    No changes yet.
                  </li>
                ) : (
                  history.entries.slice(0, 6).map((entry, index) => (
                    <SidebarMenuItem key={entry.id}>
                      <SidebarMenuButton
                        type="button"
                        aria-label={`Undo ${entry.label}`}
                        onClick={() => undoTo(index)}
                      >
                        <HugeiconsIcon icon={HistoryIcon} aria-hidden="true" />
                        <span className="truncate">{entry.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))
                )}
                {history.canRedo && (
                  <SidebarMenuItem>
                    <SidebarMenuButton type="button" aria-label="Redo last change" onClick={redo}>
                      <HugeiconsIcon icon={HistoryIcon} aria-hidden="true" />
                      <span>Redo</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <SidebarMenuButton size="lg" aria-label={"Profile menu for " + profileName} />
                  }
                >
                  <Avatar aria-hidden="true">
                    <AvatarFallback>
                      {profileName.trim().charAt(0).toUpperCase() || "A"}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">
                    {profileName}
                  </span>
                  <HugeiconsIcon icon={More01Icon} aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{profileName}</DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/archive")}>
                    <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
                    Archive
                  </DropdownMenuItem>
                  <ReportMenuItem />
                  {testMode ? (
                    <DropdownMenuItem
                      onClick={() => {
                        document.cookie = "tasks-test-mode=; Max-Age=0; Path=/; SameSite=Strict"
                        router.refresh()
                      }}
                    >
                      Exit test mode
                    </DropdownMenuItem>
                  ) : (
                    <SignOutMenuItem />
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <RunningTimerBanner projects={projects} />
        <div className="hidden items-center px-4 pt-3 md:flex lg:px-6 lg:pt-4">
          <SidebarTrigger />
        </div>
        {children}
      </SidebarInset>
      <AddTaskDialog
        open={addTaskOpen}
        onOpenChange={setAddTaskOpen}
        projects={projects}
        defaultProjectId={projectId ?? defaultProject?.id}
        onProjectCreated={(pid) => router.push("/projects/" + pid)}
        onTaskOpen={(project, taskId) => {
          const path = project.isDefault ? "/inbox" : "/projects/" + encodeURIComponent(project.id)
          router.push(`${path}?task=${encodeURIComponent(taskId)}`)
        }}
      />
      <TaskSearchDialog
        open={taskSearchOpen}
        onOpenChange={setTaskSearchOpen}
        projects={projects}
        onOpenTask={(project, taskId) => {
          const path = project.isDefault ? "/inbox" : "/projects/" + encodeURIComponent(project.id)
          router.push(`${path}?task=${encodeURIComponent(taskId)}`)
        }}
      />
      <BrainDumpDialog open={brainDumpOpen} onOpenChange={setBrainDumpOpen} />
      <Dialog open={editProjectOpen} onOpenChange={setEditProjectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
            <DialogDescription>
              Rename the project or delete it with all its tasks.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!editingProjectId || !projectNameDraft.trim()) return
              renameProject(editingProjectId, projectNameDraft)
              setEditProjectOpen(false)
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="project-name" className="text-xs font-semibold text-muted-foreground">
                Name
              </label>
              <Input
                id="project-name"
                value={projectNameDraft}
                onChange={(e) => setProjectNameDraft(e.target.value)}
                maxLength={60}
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {projectBeingEdited && !projectBeingEdited.isDefault && (
                <Button
                  type="button"
                  variant="destructive"
                  className="sm:mr-auto"
                  onClick={() => {
                    if (projectBeingEdited)
                      requestDeleteProject(projectBeingEdited.id, projectBeingEdited.name)
                  }}
                >
                  Delete project
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setEditProjectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!projectNameDraft.trim()}>
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete project?</DialogTitle>
            <DialogDescription>
              Delete &quot;{deleteTarget?.name}&quot; and all its tasks. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDeleteProject}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MobileDock showToday={pathname === "/today"} isInbox={pathname === "/inbox"} />
      <InstallButton />
    </SidebarProvider>
  )
}
