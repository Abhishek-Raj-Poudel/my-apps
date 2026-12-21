"use client"

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react"
import { formatDistanceToNow, isValid } from "date-fns"
import { toast } from "sonner"
import { Flag01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@repo/ui/button"
import { Badge } from "@/components/reui/badge"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  IssueReportInputSchema,
  listIssueReports,
  submitIssueReport,
  type IssueReport,
  type IssueReportType,
} from "@/lib/issue-reports"

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again."
}

function formatWhen(value: string) {
  const date = new Date(value)
  return isValid(date) ? formatDistanceToNow(date, { addSuffix: true }) : ""
}

const ReportDialogContext = createContext<{ openReport: () => void } | null>(null)

export function useReportDialog() {
  const context = useContext(ReportDialogContext)
  if (!context) throw new Error("useReportDialog must be used inside ReportDialogProvider")
  return context
}

/** Drop into the sidebar profile menu; the provider is mounted in the app layout. */
export function ReportMenuItem() {
  const { openReport } = useReportDialog()
  return (
    <DropdownMenuItem onClick={openReport}>
      <HugeiconsIcon icon={Flag01Icon} aria-hidden="true" />
      Report an issue
    </DropdownMenuItem>
  )
}

/** Mounted once in the app layout so the sidebar and mobile menu share one dialog. */
export function ReportDialogProvider({
  children,
  testMode,
}: {
  children: ReactNode
  testMode: boolean
}) {
  const [open, setOpen] = useState(false)
  const [reports, setReports] = useState<IssueReport[]>([])
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setFetchError("")
    try {
      setReports(await listIssueReports())
    } catch (error) {
      setFetchError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  const openReport = useCallback(() => {
    setOpen(true)
    if (!testMode) void load()
  }, [testMode, load])

  return (
    <ReportDialogContext.Provider value={{ openReport }}>
      {children}
      <IssueReportDialog
        open={open}
        onOpenChange={setOpen}
        testMode={testMode}
        reports={reports}
        loading={loading}
        fetchError={fetchError}
        onRefresh={() => void load()}
      />
    </ReportDialogContext.Provider>
  )
}

function IssueReportDialog({
  open,
  onOpenChange,
  testMode,
  reports,
  loading,
  fetchError,
  onRefresh,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  testMode: boolean
  reports: IssueReport[]
  loading: boolean
  fetchError: string
  onRefresh: () => void
}) {
  const [type, setType] = useState<IssueReportType>("bug")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")
  const titleRef = useRef<HTMLInputElement>(null)

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = IssueReportInputSchema.safeParse({
      type,
      title,
      body,
      pageUrl: window.location.pathname,
    })
    if (!parsed.success) {
      setSubmitError("Add a short title (1–120 characters). Details must stay under 5000.")
      return
    }

    setSubmitting(true)
    setSubmitError("")
    try {
      await submitIssueReport(parsed.data)
      toast.success("Report submitted — thanks!")
      setTitle("")
      setBody("")
      setType("bug")
      onRefresh()
    } catch (error) {
      setSubmitError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Report an issue</DialogTitle>
          <DialogDescription>
            Found a bug or want a feature? Write it once — everyone signed in can read it.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain">
          {testMode ? (
            <p role="status" className="text-xs text-muted-foreground">
              Reports need a real sign-in. Exit test mode to submit and view them.
            </p>
          ) : null}

          <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Type</span>
              <Button
                type="button"
                size="sm"
                variant={type === "bug" ? "default" : "outline"}
                aria-pressed={type === "bug"}
                onClick={() => setType("bug")}
              >
                Bug
              </Button>
              <Button
                type="button"
                size="sm"
                variant={type === "feature" ? "default" : "outline"}
                aria-pressed={type === "feature"}
                onClick={() => setType("feature")}
              >
                Feature request
              </Button>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Title</span>
              <Input
                ref={titleRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                aria-label="Report title"
                placeholder="e.g. Export keeps the old column order"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Details (optional)</span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={5000}
                aria-label="Report details"
                placeholder="What happened, and what did you expect?"
                className="min-h-24 w-full resize-y rounded-md border border-input bg-transparent px-2.5 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              />
            </label>

            {submitError ? (
              <p role="alert" className="text-xs text-destructive">
                {submitError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={submitting || testMode || !title.trim()}>
                {submitting ? "Submitting…" : "Submit report"}
              </Button>
              <span className="text-xs text-muted-foreground">Saved for you to triage later.</span>
            </div>
          </form>

          <Separator />

          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-tight">
              All reports{loading ? "" : ` (${reports.length})`}
            </h3>

            {loading && !testMode ? (
              <div role="status" aria-label="Loading reports" className="flex flex-col gap-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-4/5" />
              </div>
            ) : null}

            {!testMode && fetchError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-xs text-destructive"
              >
                <span>{fetchError}</span>
                <Button type="button" size="sm" variant="outline" onClick={onRefresh}>
                  Retry
                </Button>
              </div>
            ) : null}

            {!testMode && !loading && !fetchError && reports.length === 0 ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted-foreground">No reports yet.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => titleRef.current?.focus()}
                >
                  Submit the first report
                </Button>
              </div>
            ) : null}

            {!testMode && !loading && !fetchError && reports.length > 0 ? (
              <ScrollArea className="max-h-72">
                <ul className="flex flex-col gap-2 pr-3">
                  {reports.map((report) => (
                    <li key={report.id} className="flex flex-col gap-1 rounded-md border p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={report.type === "bug" ? "warning-light" : "info-light"}>
                          {report.type === "bug" ? "Bug" : "Feature"}
                        </Badge>
                        <span className="min-w-0 flex-1 text-sm font-medium">{report.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatWhen(report.createdAt)}
                        </span>
                      </div>
                      {report.body ? (
                        <p className="text-xs whitespace-pre-wrap break-words text-muted-foreground">
                          {report.body}
                        </p>
                      ) : null}
                      {report.pageUrl ? (
                        <p className="text-xs text-muted-foreground">on {report.pageUrl}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            ) : null}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}
