import { redirect } from "next/navigation"

import { getViewer } from "@/lib/viewer"
import { Metadata } from "next"

export const metadata: Metadata = { title: "Archive" }

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function ArchivePage() {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")
  const { ArchiveView } = await import("@/components/views/archive-view")
  return <ArchiveView />
}
