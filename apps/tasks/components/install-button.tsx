"use client"

import { useCallback, useEffect, useState } from "react"
import { InstallingUpdates01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const DISMISSED_KEY = "install-pill-dismissed-at"
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function getDismissedAt() {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(DISMISSED_KEY)
  if (!raw) return null
  return Number(raw)
}

function recentlyDismissed() {
  const dismissedAt = getDismissedAt()
  if (!dismissedAt) return false
  return Date.now() - dismissedAt < SEVEN_DAYS
}

export function InstallButton() {
  const [ready, setReady] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    function refresh() {
      setInstalled(isInstalled())
      setReady(true)
    }
    function onPrompt(event: Event) {
      event.preventDefault()
      setPrompt(event as InstallPromptEvent)
    }
    refresh()
    window.addEventListener("appinstalled", refresh)
    window.addEventListener("beforeinstallprompt", onPrompt)
    return () => {
      window.removeEventListener("appinstalled", refresh)
      window.removeEventListener("beforeinstallprompt", onPrompt)
    }
  }, [])

  const dismiss = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DISMISSED_KEY, String(Date.now()))
    }
    setHelpOpen(false)
  }, [])

  async function install() {
    if (!prompt) return
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === "accepted") {
      setInstalled(true)
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(DISMISSED_KEY)
      }
    }
    setPrompt(null)
  }

  if (!ready || installed || recentlyDismissed()) return null

  return (
    <div className="fixed left-4 bottom-[calc(env(safe-area-inset-bottom)+3.75rem)] z-40 lg:hidden">
      <Popover
        open={helpOpen}
        onOpenChange={(open) => {
          if (!open) dismiss()
          setHelpOpen(open)
        }}
      >
        {prompt ? (
          <Button
            type="button"
            size="lg"
            className="rounded-full shadow-lg"
            aria-label="Install app"
            onClick={() => void install()}
          >
            <HugeiconsIcon icon={InstallingUpdates01Icon} aria-hidden="true" />
            Install
          </Button>
        ) : (
          <PopoverTrigger
            render={
              <Button
                type="button"
                size="lg"
                className="rounded-full shadow-lg"
                aria-label="Install app"
              />
            }
          >
            <HugeiconsIcon icon={InstallingUpdates01Icon} aria-hidden="true" />
            Install
          </PopoverTrigger>
        )}
        <PopoverContent side="top" align="end">
          <PopoverHeader>
            <PopoverTitle>Install Tasks</PopoverTitle>
            <PopoverDescription>
              Add Tasks to your home screen and open it without the browser bar.
            </PopoverDescription>
          </PopoverHeader>
          <p className="text-sm text-muted-foreground">
            Open your browser menu and choose{" "}
            <span className="font-medium text-foreground">Install app</span> or{" "}
            <span className="font-medium text-foreground">Add to Home screen</span>. On iPhone, tap
            Share → Add to Home Screen.
          </p>
        </PopoverContent>
      </Popover>
    </div>
  )
}
