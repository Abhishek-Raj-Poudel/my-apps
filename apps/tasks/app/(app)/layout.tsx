import { redirect } from "next/navigation"

import { getViewer } from "@/lib/viewer"
import { AppShell } from "@/components/app/shell"

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer()
  if (!viewer.userId) redirect("/")

  return (
    <AppShell userId={viewer.userId} testMode={viewer.testMode}>
      {children}
    </AppShell>
  )
}
