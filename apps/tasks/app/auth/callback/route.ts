import { NextResponse, type NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const next = request.nextUrl.clone()
  next.pathname = "/"
  next.search = ""

  if (!code) {
    next.searchParams.set("authError", "The sign-in link is missing its code.")
    return NextResponse.redirect(next)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error)
    next.searchParams.set(
      "authError",
      "That sign-in link is invalid or expired. Request a new one.",
    )
  return NextResponse.redirect(next)
}
