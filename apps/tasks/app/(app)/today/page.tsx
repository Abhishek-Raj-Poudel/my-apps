import { redirect } from "next/navigation"

import { getViewer } from "@/lib/viewer"
import { Metadata } from "next"

export const metadata: Metadata = { title: "Today" }

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function TodayPage() {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")
  const { TodayView } = await import("@/components/views/today-view")
  return <TodayView userId={viewer.userId} testMode={viewer.testMode} />
}
