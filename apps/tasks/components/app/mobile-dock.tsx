import Link from "next/link"

import { Button } from "@repo/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useSidebar } from "@/components/ui/sidebar"
import {
  Add01Icon,
  Calendar01Icon,
  Download01Icon,
  FileUploadIcon,
  Flag01Icon,
  Folder01Icon,
  Menu01Icon,
  More01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

export function MobileDock({ showToday, isInbox }: { showToday: boolean; isInbox: boolean }) {
  const { toggleSidebar } = useSidebar()

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 flex items-start gap-1 border-t bg-background px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="flex flex-1 justify-center">
        <Button
          type="button"
          variant={isInbox ? "secondary" : "ghost"}
          aria-current={isInbox ? "page" : undefined}
          render={<Link href="/inbox" />}
          nativeButton={false}
        >
          <HugeiconsIcon icon={Folder01Icon} aria-hidden="true" />
          Inbox
        </Button>
      </div>
      <div className="flex flex-1 justify-center">
        <Button
          type="button"
          variant={showToday ? "secondary" : "ghost"}
          aria-current={showToday ? "page" : undefined}
          render={<Link href="/today" />}
          nativeButton={false}
        >
          <HugeiconsIcon icon={Calendar01Icon} aria-hidden="true" />
          Today
        </Button>
      </div>
      <div className="flex flex-1 justify-center">
        <Button type="button" variant="ghost" size="icon" aria-label="Menu" onClick={toggleSidebar}>
          <HugeiconsIcon icon={Menu01Icon} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}

export function MobileAddTaskButton({
  onAdd,
  onExport,
  onImport,
  onBrainDump,
  onReport,
}: {
  onAdd: () => void
  onExport?: () => void
  onImport?: () => void
  onBrainDump?: () => void
  onReport?: () => void
}) {
  return (
    <div className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+3.75rem)] z-40 lg:hidden">
      <div className="flex items-end gap-2">
        {onExport || onImport || onBrainDump || onReport ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="icon-lg"
                  className="rounded-full shadow-lg p-5 size-fit"
                  aria-label="More actions"
                />
              }
            >
              <HugeiconsIcon icon={More01Icon} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top">
              {onBrainDump ? (
                <DropdownMenuItem onClick={onBrainDump}>
                  <HugeiconsIcon icon={SparklesIcon} aria-hidden="true" />
                  Brain dump
                </DropdownMenuItem>
              ) : null}
              {onImport ? (
                <DropdownMenuItem onClick={onImport}>
                  <HugeiconsIcon icon={FileUploadIcon} aria-hidden="true" />
                  Import
                </DropdownMenuItem>
              ) : null}
              {onExport ? (
                <DropdownMenuItem onClick={onExport}>
                  <HugeiconsIcon icon={Download01Icon} aria-hidden="true" />
                  Export
                </DropdownMenuItem>
              ) : null}
              {onReport ? (
                <DropdownMenuItem onClick={onReport}>
                  <HugeiconsIcon icon={Flag01Icon} aria-hidden="true" />
                  Report an issue
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <Button
          type="button"
          size="icon-lg"
          className="rounded-full shadow-lg p-5 size-fit"
          aria-label="Add task"
          onClick={onAdd}
        >
          <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
