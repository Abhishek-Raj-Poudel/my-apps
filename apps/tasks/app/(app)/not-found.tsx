import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="grid min-h-[40vh] place-items-center p-4">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <p className="text-sm text-muted-foreground">Page not found.</p>
        <Button render={<Link href="/today" />} nativeButton={false}>
          Go to Today
        </Button>
      </div>
    </div>
  )
}
