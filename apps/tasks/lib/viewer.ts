import { cookies } from "next/headers"

import { createClient } from "@/lib/supabase/server"

export interface Viewer {
  userId: string | null
  testMode: boolean
  testModeAllowed: boolean
  configured: boolean
}

export async function getViewer(): Promise<Viewer> {
  const testModeAllowed = process.env.NODE_ENV === "development"
  const testMode = testModeAllowed && (await cookies()).get("tasks-test-mode")?.value === "1"
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )

  if (testMode) {
    return { userId: "local-test-mode", testMode: true, testModeAllowed, configured }
  }

  if (!configured) {
    return { userId: null, testMode: false, testModeAllowed, configured }
  }

  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null

  return { userId, testMode: false, testModeAllowed, configured }
}
