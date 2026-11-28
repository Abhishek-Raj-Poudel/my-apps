"use client"

import { useEffect } from "react"

import { Button } from "@/components/ui/button"

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="grid min-h-[40vh] place-items-center p-4">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <h1 className="font-heading text-sm font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">Try again.</p>
        <Button type="button" variant="outline" onClick={() => reset()}>
          Try again
        </Button>
      </div>
    </div>
  )
}
