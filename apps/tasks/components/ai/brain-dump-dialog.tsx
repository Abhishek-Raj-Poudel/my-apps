"use client"

import { useRef, useState } from "react"
import { SparklesIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { TaskPreview } from "@/components/ai/task-preview"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { applyDraft } from "@/lib/ai/apply-draft"
import {
  BrainDumpResponseSchema,
  type BrainDumpRequest,
  type Destination,
  type DraftItem,
  type Operation,
} from "@/lib/ai/schema"
import { useProjects } from "@/lib/tasks"

const EXAMPLE =
  "## Kucho\n- [ ] Fix navbar\n\n## Sujal\n- [ ] Finish product page\n\n## Umrao\n- [ ] Check server issue"

function applyOperations(draft: DraftItem[], operations: Operation[]): DraftItem[] {
  let next = [...draft]
  for (const operation of operations) {
    if (operation.op === "add_item") {
      if (!next.some((item) => item.draft_id === operation.item.draft_id)) next.push(operation.item)
    } else if (operation.op === "update_item") {
      next = next.map((item) =>
        item.draft_id === operation.draft_id ? { ...item, ...operation.fields } : item,
      )
    } else {
      next = next.filter((item) => item.draft_id !== operation.draft_id)
    }
  }
  return next
}

export function BrainDumpDialog({
  open,
  onOpenChange,
  contextProjectId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  contextProjectId?: string
}) {
  const projects = useProjects()
  const [text, setText] = useState("")
  const [followUp, setFollowUp] = useState("")
  const [draft, setDraft] = useState<DraftItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const lastRequest = useRef<{ mode: "draft" | "followup"; text: string } | null>(null)

  function close(nextOpen: boolean) {
    if (!nextOpen) {
      setText("")
      setFollowUp("")
      setDraft([])
      setError(null)
      setNotice(null)
      lastRequest.current = null
    }
    onOpenChange(nextOpen)
  }

  async function request(mode: "draft" | "followup", promptText: string) {
    if (!promptText.trim() || loading) return
    setLoading(true)
    setError(null)
    lastRequest.current = { mode, text: promptText }
    try {
      const payload: BrainDumpRequest = {
        mode,
        text: promptText.slice(0, 8000),
        projects: projects.map((project) => ({
          id: project.id,
          name: project.name,
          kind: project.isDefault ? "inbox" : "regular",
        })),
        draft: mode === "followup" ? draft : undefined,
        contextProjectId: contextProjectId ?? null,
        now: new Date().toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        idempotencyKey,
      }
      const response = await fetch("/api/ai/brain-dump", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not organize your dump."
        throw new Error(message)
      }
      const parsed = BrainDumpResponseSchema.safeParse(data)
      if (!parsed.success) throw new Error("The draft was invalid. Please try again.")
      if (parsed.data.mode === "draft") {
        setDraft(parsed.data.items)
        setText("")
      } else {
        const operations = parsed.data.operations
        setDraft((current) => applyOperations(current, operations))
        setFollowUp("")
      }
      if (response.headers.get("x-brain-dump-provider") === "mock") {
        setNotice("Using the local draft helper — no AI key is configured.")
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not organize your dump.")
    } finally {
      setLoading(false)
    }
  }

  function approve() {
    if (loading || draft.length === 0) return
    setLoading(true)
    const count = draft.length
    applyDraft(draft)
    toast.success(`Added ${count} ${count === 1 ? "item" : "items"} to your projects`)
    close(false)
    setLoading(false)
  }

  function retry() {
    const last = lastRequest.current
    if (last) void request(last.mode, last.text)
  }

  function changeItem(draftId: string, patch: Partial<DraftItem>) {
    setDraft((current) =>
      current.map((item) => (item.draft_id === draftId ? { ...item, ...patch } : item)),
    )
  }

  function renameGroup(from: string, to: string) {
    setDraft((current) =>
      current.map((item) =>
        item.destination.type === "new_project" && item.destination.name === from
          ? { ...item, destination: { type: "new_project", name: to } }
          : item,
      ),
    )
  }

  function rejectGroup(name: string) {
    setDraft((current) =>
      current.map((item) =>
        item.destination.type === "new_project" && item.destination.name === name
          ? { ...item, destination: { type: "inbox" } }
          : item,
      ),
    )
  }

  function moveToGroup(draftId: string, groupKey: string) {
    setDraft((current) =>
      current.map((item) => {
        if (item.draft_id !== draftId) return item
        let destination: Destination
        if (groupKey === "inbox") {
          destination = { type: "inbox" }
        } else if (groupKey.startsWith("project:")) {
          destination = { type: "existing", project_id: groupKey.slice("project:".length) }
        } else {
          destination = { type: "new_project", name: groupKey.slice("new:".length) }
        }
        return { ...item, destination }
      }),
    )
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-3xl max-h-[calc(100dvh-2rem)] overflow-hidden flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>Brain dump</DialogTitle>
          <DialogDescription>
            Put everything on your mind in one place. Review the proposed items, then add them all
            at once.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              What&apos;s on your mind?
            </span>
            <textarea
              value={text}
              aria-label="Brain dump text"
              maxLength={8000}
              placeholder="Type or paste anything — tasks, ideas, follow-ups…"
              onChange={(event) => setText(event.target.value)}
              className="min-h-32 w-full resize-y rounded-md border border-input bg-transparent px-2.5 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void request("draft", text)}
              disabled={loading || !text.trim()}
            >
              <HugeiconsIcon icon={SparklesIcon} aria-hidden="true" />
              Propose items
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setText(EXAMPLE)}
              disabled={loading || draft.length > 0}
            >
              Use example
            </Button>
            {notice ? (
              <p role="status" className="text-xs text-muted-foreground">
                {notice}
              </p>
            ) : null}
          </div>
          {loading && draft.length === 0 ? (
            <div role="status" aria-label="Organizing your dump" className="flex flex-col gap-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-5/6" />
              <Skeleton className="h-9 w-2/3" />
            </div>
          ) : null}
          {loading && draft.length > 0 ? (
            <p role="status" className="text-xs text-muted-foreground">
              Updating draft…
            </p>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-xs text-destructive"
            >
              <span>{error}</span>
              <Button type="button" size="sm" variant="outline" onClick={retry}>
                Retry
              </Button>
            </div>
          ) : null}
          {draft.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-tight">Review draft</h3>
              <TaskPreview
                items={draft}
                projects={projects}
                submitting={loading}
                onItemChange={changeItem}
                onDelete={(draftId) =>
                  setDraft((current) => current.filter((item) => item.draft_id !== draftId))
                }
                onRenameGroup={renameGroup}
                onRejectGroup={rejectGroup}
                onAddManual={() =>
                  setDraft((current) => [
                    ...current,
                    {
                      draft_id: crypto.randomUUID(),
                      title: "New task",
                      description: "",
                      destination: { type: "inbox" },
                      due_date: "",
                      priority: 4,
                      confidence: 1,
                      original_text: "",
                    },
                  ])
                }
                onSubmit={approve}
                onMoveToGroup={moveToGroup}
              />
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Need a change? Ask for it here.
                </span>
                <div className="flex gap-2">
                  <Input
                    value={followUp}
                    aria-label="Follow-up request"
                    placeholder="Make the homepage task high priority"
                    onChange={(event) => setFollowUp(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault()
                        void request("followup", followUp)
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void request("followup", followUp)}
                    disabled={loading || !followUp.trim()}
                  >
                    Send
                  </Button>
                </div>
              </label>
            </section>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
