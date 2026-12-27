"use client"

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type SubmitEvent,
} from "react"
import { AlertDialog } from "@base-ui/react/alert-dialog"
import {
  Add01Icon,
  ArrowUp01Icon,
  Folder01Icon,
  XIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { CsvImportDialog } from "@/components/csv-import-dialog"
import {
  TaskDatePicker,
  TaskLabelPicker,
  TaskPriorityOptions,
  TaskPriorityPicker,
  TaskProjectPicker,
} from "@/components/task-pickers"
import { Badge } from "@/components/reui/badge"
import { Button } from "@repo/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  addProject,
  addTask,
  collectLabels,
  formatDurationMinutes,
  fromISO,
  PRIORITY_LABELS,
  todayISO,
  toISO,
  type Priority,
  type Project,
} from "@/lib/tasks"
import { parseTaskInput, type TaskInputToken } from "@/lib/parse-task-input"
import { findSimilarTasks } from "@/lib/task-search"

function TaskInputHighlight({
  value,
  tokens,
  inputRef,
  onChange,
  onKeyDown,
  onCaretChange,
}: {
  value: string
  tokens: TaskInputToken[]
  inputRef: React.RefObject<HTMLTextAreaElement | null>
  onChange: (value: string, caret: number) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onCaretChange?: (caret: number) => void
}) {
  const mirrorRef = useRef<HTMLDivElement>(null)
  const ranges = useMemo(() => [...tokens].sort((a, b) => a.start - b.start), [tokens])

  useLayoutEffect(() => {
    const input = inputRef.current
    const mirror = mirrorRef.current
    if (!input || !mirror) return
    input.style.height = "0px"
    const height = Math.min(160, Math.max(40, input.scrollHeight))
    input.style.height = `${height}px`
    mirror.style.height = `${height}px`
  }, [inputRef, value])

  const highlightedText = []
  let position = 0
  for (const token of ranges) {
    if (token.start < position) continue
    highlightedText.push(value.slice(position, token.start))
    highlightedText.push(
      <span key={`${token.type}-${token.start}`} className="bg-primary/15 text-foreground">
        {value.slice(token.start, token.end)}
      </span>,
    )
    position = token.end
  }
  highlightedText.push(value.slice(position))

  return (
    <div className="relative grid min-h-10 min-w-0">
      <div
        ref={mirrorRef}
        aria-hidden="true"
        className="pointer-events-none col-start-1 row-start-1 min-h-10 max-h-40 overflow-hidden whitespace-pre-wrap wrap-break-word p-2 text-sm leading-6"
      >
        {value ? highlightedText : " "}
      </div>
      <textarea
        ref={inputRef}
        rows={1}
        value={value}
        onChange={(event) =>
          onChange(event.target.value, event.target.selectionStart ?? event.target.value.length)
        }
        onClick={(event) =>
          onCaretChange?.(event.currentTarget.selectionStart ?? event.currentTarget.value.length)
        }
        onKeyUp={(event) =>
          onCaretChange?.(event.currentTarget.selectionStart ?? event.currentTarget.value.length)
        }
        onKeyDown={onKeyDown}
        onScroll={(event) => {
          if (mirrorRef.current) mirrorRef.current.scrollTop = event.currentTarget.scrollTop
        }}
        placeholder="Task name"
        aria-label="Task name"
        aria-describedby="quick-add-parsed-values"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="col-start-1 row-start-1 min-h-10 max-h-40 w-full resize-none overflow-auto whitespace-pre-wrap wrap-break-word bg-transparent p-2 text-sm leading-6 text-transparent caret-foreground outline-none placeholder:text-muted-foreground selection:bg-primary/20 selection:text-transparent"
      />
    </div>
  )
}

function TokenChip({
  children,
  label,
  onRemove,
}: {
  children: React.ReactNode
  label: string
  onRemove: () => void
}) {
  return (
    <Badge variant="secondary" radius="full" className="gap-1.5">
      <span>{children}</span>
      <Button type="button" size="icon-xs" variant="ghost" aria-label={label} onClick={onRemove}>
        <HugeiconsIcon icon={XIcon} aria-hidden="true" />
      </Button>
    </Badge>
  )
}

function QuickAddOptionsMenu({
  priority,
  status,
  columns,
  onPriorityChange,
  onStatusChange,
  onStartDateChange,
  onAddLabel,
  onImportCsv,
}: {
  priority: Priority | null
  status: string | null
  columns: Project["columns"]
  onPriorityChange: (value: string) => void
  onStatusChange: (value: string) => void
  onStartDateChange: (value: string) => void
  onAddLabel: () => void
  onImportCsv: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" size="icon-sm" variant="ghost" aria-label="More task options" />
        }
      >
        <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Priority</DropdownMenuLabel>
          <TaskPriorityOptions
            value={priority}
            onSelect={(value) => onPriorityChange(String(value))}
          />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Status</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={status ?? ""} onValueChange={onStatusChange}>
            {columns.map((column) => (
              <DropdownMenuRadioItem key={column.key} value={column.key}>
                {column.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Start date</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onStartDateChange(todayISO())}>Today</DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              const tomorrow = new Date()
              tomorrow.setDate(tomorrow.getDate() + 1)
              onStartDateChange(toISO(tomorrow))
            }}
          >
            Tomorrow
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onAddLabel}>
          <HugeiconsIcon icon={Tag01Icon} aria-hidden="true" />
          Add label
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onImportCsv}>Import CSV</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function QuickAddToolbar({
  priority,
  status,
  columns,
  hasText,
  canSubmit,
  onPriorityChange,
  onStatusChange,
  onStartDateChange,
  onAddLabel,
  onImportCsv,
  onClose,
  children,
}: {
  priority: Priority | null
  status: string | null
  columns: Project["columns"]
  hasText: boolean
  canSubmit: boolean
  onPriorityChange: (value: string) => void
  onStatusChange: (value: string) => void
  onStartDateChange: (value: string) => void
  onAddLabel: () => void
  onImportCsv: () => void
  onClose: () => void
  children?: React.ReactNode
}) {
  return (
    <>
      <div className="col-start-1 row-start-1">
        <QuickAddOptionsMenu
          priority={priority}
          status={status}
          columns={columns}
          onPriorityChange={onPriorityChange}
          onStatusChange={onStatusChange}
          onStartDateChange={onStartDateChange}
          onAddLabel={onAddLabel}
          onImportCsv={onImportCsv}
        />
      </div>
      {children}
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="Close quick add"
        onClick={onClose}
        className="col-start-3 row-start-1"
      >
        <HugeiconsIcon icon={XIcon} aria-hidden="true" />
      </Button>
      <Button
        type="submit"
        size="icon-sm"
        variant={hasText ? undefined : "ghost"}
        disabled={!hasText || !canSubmit}
        aria-label={hasText ? "Add task" : "Enter a task to add"}
        className="col-start-4 row-start-1"
      >
        <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" />
      </Button>
    </>
  )
}

export function AddTaskDialog({
  open,
  onOpenChange,
  projects,
  defaultProjectId,
  onProjectCreated,
  onTaskOpen,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: Project[]
  defaultProjectId?: string
  onProjectCreated: (projectId: string) => void
  onTaskOpen: (project: Project, taskId: string) => void
}) {
  const [draft, setDraft] = useState("")
  const [referenceDate, setReferenceDate] = useState(() => new Date(2000, 0, 1))
  const [projectOverride, setProjectOverride] = useState<string | null | undefined>(undefined)
  const [dateOverride, setDateOverride] = useState<string | null | undefined>(undefined)
  const [priorityOverride, setPriorityOverride] = useState<Priority | null | undefined>(undefined)
  const [statusOverride, setStatusOverride] = useState<string | null>(null)
  const [startOverride, setStartOverride] = useState<string | null>(null)
  const [estimateOverride, setEstimateOverride] = useState<number | null | undefined>(undefined)
  const [addedLabels, setAddedLabels] = useState<string[]>([])
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [duplicatePrompt, setDuplicatePrompt] = useState(false)
  const [csvOpen, setCsvOpen] = useState(false)
  const [caret, setCaret] = useState(0)
  const [hashtagIndex, setHashtagIndex] = useState(0)
  const [dismissedHashtagKey, setDismissedHashtagKey] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const hasText = draft.length > 0
  const parsed = useMemo(() => parseTaskInput(draft, referenceDate), [draft, referenceDate])

  const activeHashtag = useMemo(() => {
    const beforeCaret = draft.slice(0, caret)
    const match = /(?:^|\s)#([^\s]*)$/.exec(beforeCaret)
    if (!match) return null
    const leadingSpace = match[0].length - match[1].length - 1
    const tokenStart = match.index + leadingSpace
    return { query: match[1], tokenStart, tokenEnd: caret }
  }, [draft, caret])

  const hashtagQuery = activeHashtag?.query.trim() ?? ""
  const matchingProjects = useMemo(() => {
    if (!activeHashtag) return []
    const q = hashtagQuery.toLocaleLowerCase()
    return projects.filter((p) => !p.archived && p.name.toLocaleLowerCase().includes(q))
  }, [activeHashtag, hashtagQuery, projects])

  const canCreateFromHashtag =
    Boolean(activeHashtag) &&
    hashtagQuery.length > 0 &&
    !projects.some((p) => p.name.toLocaleLowerCase() === hashtagQuery.toLocaleLowerCase())

  const hashtagKey = activeHashtag ? `${activeHashtag.tokenStart}:${activeHashtag.query}` : null
  const hashtagOpen =
    Boolean(activeHashtag) &&
    hashtagKey !== dismissedHashtagKey &&
    (matchingProjects.length > 0 || canCreateFromHashtag)
  const hashtagOptionCount = matchingProjects.length + (canCreateFromHashtag ? 1 : 0)

  const parsedProject = parsed.project
    ? projects.find(
        (project) => project.name.toLocaleLowerCase() === parsed.project?.toLocaleLowerCase(),
      )
    : undefined
  const selectedProject =
    projectOverride === undefined
      ? (parsedProject ??
        (parsed.project ? undefined : projects.find((project) => project.id === defaultProjectId)))
      : projects.find((project) => project.id === projectOverride)
  const projectDisplayName =
    projectOverride === null
      ? "Project"
      : projectOverride !== undefined
        ? (selectedProject?.name ?? "Project")
        : (parsed.project ?? selectedProject?.name ?? "Project")
  const effectiveDate = dateOverride === undefined ? parsed.date : dateOverride
  const effectiveStart = startOverride === undefined ? parsed.start : startOverride
  const effectivePriority = priorityOverride === undefined ? parsed.priority : priorityOverride
  const effectiveStatus = statusOverride ?? null
  const effectiveEstimate = estimateOverride === undefined ? parsed.estimateMinutes : estimateOverride
  const effectiveColumns =
    selectedProject?.columns ??
    projects.find((project) => project.id === defaultProjectId)?.columns ??
    []
  // Text stays the source of truth for labels (`@label` tokens); the dropdown
  // adds labels on top without typing.
  const effectiveLabels = useMemo(
    () => [...new Set([...parsed.labels, ...addedLabels])],
    [parsed.labels, addedLabels],
  )
  const labelOptions = useMemo(
    () => collectLabels(projects.flatMap((project) => project.tasks)),
    [projects],
  )
  const canSubmit = Boolean(parsed.title.trim())
  const similarTasks = useMemo(
    () => findSimilarTasks(projects, parsed.title),
    [projects, parsed.title],
  )
  // Same rule as the priority picker: the control stays visible while the
  // value exists in the draft (typed "@tag" or added via the dropdown), and
  // also while a tag is being typed ("@" not yet a complete token).
  const writingLabel = effectiveLabels.length > 0 || /(^|\s)@[^\s]*$/.test(draft)
  const parsedAnnouncement = [
    parsed.title.trim() ? `Task: ${parsed.title.trim()}` : "",
    projectDisplayName !== "Project" ? `Project: ${projectDisplayName}` : "",
    effectiveDate ? `Due ${fromISO(effectiveDate).toLocaleDateString()}` : "",
    effectivePriority ? `Priority ${PRIORITY_LABELS[effectivePriority]}` : "",
    effectiveEstimate ? `Estimate ${formatDurationMinutes(effectiveEstimate)}` : "",
    effectiveLabels.length ? `Labels: ${effectiveLabels.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(". ")

  useEffect(() => {
    if (!open) return
    textareaRef.current?.focus()
  }, [open])

  function handleDraftChange(value: string, nextCaret: number) {
    if (!draft) setReferenceDate(new Date())
    setDraft(value)
    setDuplicatePrompt(false)
    setCaret(nextCaret)
    setHashtagIndex(0)
    setDismissedHashtagKey(null)
  }

  function updateDraftAndCaret(nextValue: string, nextCaret: number) {
    if (!draft) setReferenceDate(new Date())
    setDraft(nextValue)
    setCaret(nextCaret)
    window.setTimeout(() => {
      const input = textareaRef.current
      input?.focus()
      input?.setSelectionRange(nextCaret, nextCaret)
    }, 0)
  }

  function applyHashtagProject(projectId: string) {
    if (!activeHashtag) return
    const before = draft.slice(0, activeHashtag.tokenStart)
    const after = draft.slice(activeHashtag.tokenEnd)
    const combined = `${before}${after.startsWith(" ") && before.endsWith(" ") ? after.slice(1) : after}`
    const nextCaret = Math.min(activeHashtag.tokenStart, combined.length)
    handleProjectSelect(projectId)
    setDismissedHashtagKey(null)
    updateDraftAndCaret(combined, nextCaret)
  }

  function createAndApplyHashtagProject() {
    if (!canCreateFromHashtag) return
    const id = addProject(hashtagQuery)
    applyHashtagProject(id)
  }

  function removeTokens(type: TaskInputToken["type"]) {
    const removals = parsed.tokens
      .filter((token) => token.type === type)
      .sort((a, b) => b.start - a.start)
    let nextDraft = draft
    for (const token of removals)
      nextDraft = `${nextDraft.slice(0, token.start)} ${nextDraft.slice(token.end)}`
    nextDraft = nextDraft.replace(/\s+/g, " ").trim()
    setDraft(nextDraft)
  }

  function closeFromX() {
    if (draft.trim()) {
      setConfirmDiscard(true)
      return
    }
    onOpenChange(false)
  }

  function discardDraft() {
    setDraft("")
    setProjectOverride(undefined)
    setDateOverride(undefined)
    setPriorityOverride(undefined)
    setStatusOverride(null)
    setStartOverride(null)
    setEstimateOverride(undefined)
    setAddedLabels([])
    setConfirmDiscard(false)
    onOpenChange(false)
  }

  function addLabelAtCaret() {
    const input = textareaRef.current
    const caret = input?.selectionStart ?? draft.length
    const prefix = caret > 0 && !/\s/.test(draft[caret - 1]) ? " " : ""
    const insertion = `${prefix}@`
    updateDraftAndCaret(
      `${draft.slice(0, caret)}${insertion}${draft.slice(caret)}`,
      caret + insertion.length,
    )
  }

  function removeLabelTokens(labels: string[]) {
    const removals = parsed.tokens
      .filter((item) => item.type === "label" && labels.includes(item.value))
      .sort((a, b) => b.start - a.start)
    let nextDraft = draft
    for (const token of removals)
      nextDraft = `${nextDraft.slice(0, token.start)} ${nextDraft.slice(token.end)}`
    nextDraft = nextDraft.replace(/\s+/g, " ").trim()
    setDraft(nextDraft)
  }

  function handleLabelsChange(labels: string[]) {
    const removed = effectiveLabels.filter((item) => !labels.includes(item))
    const added = labels.filter((item) => !effectiveLabels.includes(item))
    if (removed.length > 0) {
      setAddedLabels(addedLabels.filter((item) => !removed.includes(item)))
      removeLabelTokens(removed)
    }
    if (added.length > 0) {
      setAddedLabels([...new Set([...addedLabels, ...added])])
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (hashtagOpen && hashtagOptionCount > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault()
        setHashtagIndex((i) => (i + 1) % hashtagOptionCount)
        return
      }
      if (event.key === "ArrowUp") {
        event.preventDefault()
        setHashtagIndex((i) => (i - 1 + hashtagOptionCount) % hashtagOptionCount)
        return
      }
      if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey) {
        event.preventDefault()
        const safeIndex = hashtagIndex % hashtagOptionCount
        if (safeIndex < matchingProjects.length) {
          applyHashtagProject(matchingProjects[safeIndex].id)
        } else {
          createAndApplyHashtagProject()
        }
        return
      }
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        setDismissedHashtagKey(hashtagKey)
        return
      }
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function handleSubmit(event?: SubmitEvent<HTMLFormElement>, forceDuplicate = false) {
    event?.preventDefault()
    if (!canSubmit) return
    if (!forceDuplicate && similarTasks.length > 0) {
      setDuplicatePrompt(true)
      return
    }

    let projectId = ""
    let project = selectedProject
    if (projectOverride !== undefined) {
      projectId = projectOverride ?? ""
    } else if (parsed.project) {
      projectId = parsedProject?.id ?? ""
      if (!projectId) {
        projectId = addProject(parsed.project)
        project = {
          id: projectId,
          name: parsed.project,
          isDefault: false,
          archived: false,
          columns: [
            { key: "todo", label: "To do" },
            { key: "doing", label: "Doing" },
            { key: "done", label: "Done" },
          ],
          tasks: [],
        }
      }
    } else {
      projectId =
        defaultProjectId ??
        projects.find((project) => project.isDefault)?.id ??
        projects[0]?.id ??
        ""
    }
    if (!projectId)
      projectId =
        projects.find((project) => project.isDefault)?.id ??
        defaultProjectId ??
        projects[0]?.id ??
        ""
    if (!projectId) return

    const due = effectiveDate
    const today = todayISO()
    const start = startOverride ?? parsed.start ?? (due && due < today ? due : today)
    const priority = effectivePriority ?? 4
    const status = effectiveStatus ?? project?.columns[0]?.key ?? "todo"
    addTask(projectId, {
      title: parsed.title.trim(),
      priority,
      start,
      due,
      status,
      labels: effectiveLabels,
      estimateMinutes: effectiveEstimate ?? null,
    })

    setDraft("")
    setDuplicatePrompt(false)
    setProjectOverride(projectId)
    setDateOverride(undefined)
    setPriorityOverride(undefined)
    setStatusOverride(null)
    setStartOverride(null)
    setEstimateOverride(undefined)
    setAddedLabels([])
    setReferenceDate(new Date())
    textareaRef.current?.focus()
  }

  function handleProjectSelect(projectId: string) {
    setProjectOverride(projectId)
    setStatusOverride(null)
  }

  function handleImportCsv() {
    onOpenChange(false)
    setCsvOpen(true)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="bottom-[max(env(safe-area-inset-bottom),1rem)] top-auto translate-y-0 ring-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:max-w-2xl p-4"
        >
          <DialogTitle className="sr-only">Quick add task</DialogTitle>
          <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-0">
            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-1.5">
              <div
                className={`min-w-0 ${hasText ? "col-span-4 row-start-1" : "col-start-2 row-start-1"}`}
              >
                <TaskInputHighlight
                  value={draft}
                  tokens={parsed.tokens}
                  inputRef={textareaRef}
                  onChange={handleDraftChange}
                  onKeyDown={handleKeyDown}
                  onCaretChange={setCaret}
                />
              </div>
              {!hasText && (
                <QuickAddToolbar
                  priority={null}
                  status={null}
                  columns={effectiveColumns}
                  hasText={hasText}
                  canSubmit={canSubmit}
                  onPriorityChange={(value) => setPriorityOverride(Number(value) as Priority)}
                  onStatusChange={setStatusOverride}
                  onStartDateChange={setStartOverride}
                  onAddLabel={addLabelAtCaret}
                  onImportCsv={handleImportCsv}
                  onClose={closeFromX}
                />
              )}
            </div>

            {hashtagOpen && (
              <div
                role="listbox"
                aria-label="Select or create project"
                className="mt-1.5 flex max-h-48 flex-col overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
              >
                {matchingProjects.map((project, index) => (
                  <button
                    key={project.id}
                    type="button"
                    role="option"
                    aria-selected={hashtagIndex % hashtagOptionCount === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyHashtagProject(project.id)}
                    className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm ${
                      hashtagIndex % hashtagOptionCount === index
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-accent/60"
                    }`}
                  >
                    <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" className="size-4" />
                    <span className="truncate">{project.name}</span>
                  </button>
                ))}
                {canCreateFromHashtag && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={hashtagIndex % hashtagOptionCount === matchingProjects.length}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={createAndApplyHashtagProject}
                    className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm ${
                      hashtagIndex % hashtagOptionCount === matchingProjects.length
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-accent/60"
                    }`}
                  >
                    <HugeiconsIcon icon={Add01Icon} aria-hidden="true" className="size-4" />
                    <span className="truncate">Create project &quot;{hashtagQuery}&quot;</span>
                  </button>
                )}
              </div>
            )}

            <div
              className={`grid ${hasText ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              aria-hidden={!hasText}
              inert={!hasText}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] origin-top items-center gap-x-1.5 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity motion-reduce:duration-100 ${hasText ? "translate-y-0 scale-y-100 opacity-100" : "-translate-y-1 scale-y-95 opacity-0"}`}
                >
                  <QuickAddToolbar
                    priority={effectivePriority}
                    status={effectiveStatus}
                    columns={effectiveColumns}
                    hasText={hasText}
                    canSubmit={canSubmit}
                    onPriorityChange={(value) => setPriorityOverride(Number(value) as Priority)}
                    onStatusChange={setStatusOverride}
                    onStartDateChange={setStartOverride}
                    onAddLabel={addLabelAtCaret}
                    onImportCsv={handleImportCsv}
                    onClose={closeFromX}
                  >
                    <div className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-center gap-1">
                      <TaskProjectPicker
                        projects={projects}
                        value={selectedProject?.id ?? ""}
                        label={projectDisplayName}
                        prefix={false}
                        onSelect={handleProjectSelect}
                        onClear={() => {
                          removeTokens("project")
                          setProjectOverride(null)
                        }}
                      />
                      <TaskDatePicker
                        mode="single"
                        compact
                        value={effectiveDate ? fromISO(effectiveDate) : undefined}
                        onSelect={(date) => date && setDateOverride(toISO(date))}
                        onClear={() => {
                          removeTokens("date")
                          setDateOverride(null)
                        }}
                      />
                      {effectivePriority && (
                        <TaskPriorityPicker
                          value={effectivePriority}
                          onSelect={(value) => setPriorityOverride(value)}
                        />
                      )}
                      {writingLabel && (
                        <TaskLabelPicker
                          options={labelOptions}
                          value={effectiveLabels}
                          onChange={handleLabelsChange}
                          onAdd={addLabelAtCaret}
                        />
                      )}
                      {statusOverride && (
                        <TokenChip label="Clear status" onRemove={() => setStatusOverride(null)}>
                          {effectiveColumns.find((column) => column.key === statusOverride)
                            ?.label ?? statusOverride}
                        </TokenChip>
                      )}
                      {effectiveEstimate && (
                        <TokenChip
                          label="Clear estimate"
                          onRemove={() => {
                            removeTokens("estimate")
                            setEstimateOverride(null)
                          }}
                        >
                          {formatDurationMinutes(effectiveEstimate)}
                        </TokenChip>
                      )}
                      {effectiveStart && (
                        <TokenChip
                          label="Clear start date"
                          onRemove={() => {
                            removeTokens("start")
                            setStartOverride(null)
                          }}
                        >
                          Starts{" "}
                          {fromISO(effectiveStart).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </TokenChip>
                      )}
                    </div>
                  </QuickAddToolbar>
                </div>
              </div>
            </div>
          </form>
          {duplicatePrompt && similarTasks.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-3" role="alert">
              <p className="text-sm font-medium">Similar tasks already exist</p>
              <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto">
                {similarTasks.slice(0, 5).map(({ task, project }) => (
                  <li
                    key={`${project.id}:${task.id}`}
                    className="flex min-w-0 items-center justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {task.title} <span className="text-muted-foreground">· {project.name}</span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        onOpenChange(false)
                        onTaskOpen(project, task.id)
                      }}
                    >
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSubmit(undefined, true)}
                >
                  Add anyway
                </Button>
              </div>
            </div>
          )}
          <div
            id="quick-add-parsed-values"
            className="sr-only"
            aria-live="polite"
            aria-atomic="true"
          >
            {parsedAnnouncement}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog.Root open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialog.Portal>
          {/* The alert dialog backdrop must cover the viewport to block interaction while confirming draft discard. */}
          {/* AlertDialog owns this full-screen backdrop. */}
          <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 supports-backdrop-filter:backdrop-blur-xs" />
          <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 bg-popover p-4 text-sm text-popover-foreground outline-none sm:max-w-md">
            <div className="flex flex-col gap-2">
              <AlertDialog.Title className="font-heading leading-none font-medium">
                Discard this draft?
              </AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted-foreground">
                Your task text will be cleared.
              </AlertDialog.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Close render={<Button type="button" variant="outline" />}>
                Keep editing
              </AlertDialog.Close>
              <Button type="button" variant="destructive" onClick={discardDraft}>
                Discard draft
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <CsvImportDialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        onProjectCreated={onProjectCreated}
      />
    </>
  )
}
