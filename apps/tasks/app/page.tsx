import { redirect } from "next/navigation"

import { SignInForm } from "@/components/sign-in-form"
import { getViewer } from "@/lib/viewer"

// Auth reads cookies, so this segment cannot prerender instantly.
export const instant = false

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ authError?: string }>
}) {
  const params = await searchParams
  const viewer = await getViewer()

  if (viewer.userId) redirect("/today")

  return (
    <SignInForm
      configured={viewer.configured}
      initialError={params.authError}
      testModeAllowed={viewer.testModeAllowed}
    />
  )
}
