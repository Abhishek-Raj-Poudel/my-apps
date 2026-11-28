"use client"

import { useState, type SubmitEvent } from "react"
import { File01Icon, FileUploadIcon, XIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { formatBytes, useFileUpload } from "@/hooks/use-file-upload"
import { parseCsvTasks, type CsvResult } from "@/lib/parse-csv"
import { parseMarkdownTasks } from "@/lib/parse-markdown"
import { COLUMNS, getProjects, importTasksByProject, type BoardColumn } from "@/lib/tasks"

/** The project's own columns, so exported labels parse back to their keys. */
function projectColumns(name: string): BoardColumn[] {
  const normalized = name.trim().toLocaleLowerCase()
  const project = normalized
    ? getProjects().find((item) => item.name.trim().toLocaleLowerCase() === normalized)
    : undefined
  return project?.columns ?? [...COLUMNS]
}

export function CsvImportDialog({
  open,
  onOpenChange,
  onProjectCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onProjectCreated: (projectId: string) => void
}) {
  const [projectName, setProjectName] = useState("")
  const [result, setResult] = useState<CsvResult | null>(null)
  const [fileName, setFileName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)
  const [uploadState, uploadActions] = useFileUpload({
    accept: ".csv,.md,text/csv,text/markdown",
    maxFiles: 1,
    onFilesAdded: (files) => {
      const file = files[0]?.file
      if (file instanceof File) void readFile(file)
    },
  })
  const importError = error ?? result?.error ?? uploadState.errors[0] ?? null

  async function readFile(file: File) {
    const fallbackProject = projectName.trim() || file.name.replace(/\.(csv|md)$/i, "")
    setFileName(file.name)
    setProjectName((current) => current || fallbackProject)
    setResult(null)
    setError(null)
    setIsReading(true)
    try {
      const source = await file.text()
      const columnsFor = (name: string) => projectColumns(name || fallbackProject)
      setResult(
        /\.md$/i.test(file.name)
          ? parseMarkdownTasks(source, columnsFor)
          : parseCsvTasks(source, columnsFor),
      )
    } catch {
      setError("Could not read this file. Choose it again to retry.")
    } finally {
      setIsReading(false)
    }
  }

  function clearFile() {
    uploadActions.clearFiles()
    setFileName("")
    setResult(null)
    setError(null)
  }

  function close(nextOpen: boolean) {
    if (!nextOpen) {
      setProjectName("")
      setResult(null)
      setFileName("")
      setError(null)
      uploadActions.clearFiles()
      uploadActions.clearErrors()
    }
    onOpenChange(nextOpen)
  }

  function handleImport(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!result || result.error) return
    const fallbackProjectName = projectName.trim()
    if (result.tasks.some((task) => !task.projectName) && !fallbackProjectName) {
      setError("Enter a project name or add a project value to every task row.")
      return
    }
    const projectId = importTasksByProject(
      result.tasks.map(({ projectName: rowProject, ...task }) => ({
        projectName: rowProject || fallbackProjectName,
        task,
      })),
    )
    close(false)
    onProjectCreated(projectId)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import tasks</DialogTitle>
          <DialogDescription>
            Import tasks into projects from a CSV or Markdown file.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleImport} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Default project name (optional)
            </span>
            <Input
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="Imported tasks"
              maxLength={60}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">CSV or Markdown file</span>
            <div
              className={`flex min-h-36 flex-col items-center justify-center gap-2 border border-dashed p-4 text-center transition-colors ${
                uploadState.isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-muted/50"
              }`}
              onDragEnter={uploadActions.handleDragEnter}
              onDragLeave={uploadActions.handleDragLeave}
              onDragOver={uploadActions.handleDragOver}
              onDrop={uploadActions.handleDrop}
            >
              <input
                {...uploadActions.getInputProps({
                  "aria-label": "Choose a CSV or Markdown file",
                  className: "sr-only",
                  tabIndex: -1,
                })}
              />
              <HugeiconsIcon
                icon={FileUploadIcon}
                aria-hidden="true"
                className="size-5 text-muted-foreground"
              />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium">Drop your CSV or Markdown file here</p>
                <p className="text-xs text-muted-foreground">or choose a file from your device</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={uploadActions.openFileDialog}
              >
                Choose file
              </Button>
            </div>
            {uploadState.files[0] && (
              <div className="flex items-center gap-2 border border-border px-3 py-2">
                <HugeiconsIcon
                  icon={File01Icon}
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {uploadState.files[0].file.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatBytes(uploadState.files[0].file.size)}
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Remove selected file"
                  onClick={clearFile}
                >
                  <HugeiconsIcon icon={XIcon} aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            CSV headers: id, title, description, project, priority, start, due, has_dates, status,
            labels, parent. Markdown uses the exported layout: <code>#</code> project,{" "}
            <code>##</code> status, <code>- [ ]</code> task and an indented <code>key: value</code>{" "}
            line. Re-importing an exported file updates tasks by id (or by title when there is no
            id). Missing projects are created. Dates use YYYY-MM-DD.
          </p>
          {!isReading && !fileName && (
            <p className="text-sm text-muted-foreground">Choose a file to preview its tasks.</p>
          )}
          {isReading && (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Skeleton className="h-4 w-24" />
              Reading {fileName}…
            </div>
          )}
          {!isReading && importError && (
            <div className="flex flex-col gap-2" role="alert">
              <p className="text-sm text-destructive">{importError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={uploadActions.openFileDialog}
              >
                Choose another file
              </Button>
            </div>
          )}
          {!isReading && !importError && fileName && result && (
            <p role="status" className="text-sm text-muted-foreground">
              {result.tasks.length} tasks ready from {fileName}.
            </p>
          )}

          <DialogFooter>
            <Button
              type="submit"
              disabled={
                isReading ||
                !result ||
                Boolean(importError) ||
                (result.tasks.some((task) => !task.projectName) && !projectName.trim())
              }
            >
              Import tasks
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
