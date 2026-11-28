import { redirect } from "next/navigation"

import { getViewer } from "@/lib/viewer"

export const metadata = { title: "Inbox" }

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function InboxPage() {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")
  const { InboxView } = await import("@/components/views/inbox-view")
  return <InboxView userId={viewer.userId} testMode={viewer.testMode} />
}
