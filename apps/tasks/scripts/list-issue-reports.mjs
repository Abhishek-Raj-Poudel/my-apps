// Admin helper: print reports written in the Tasks app so they can be triaged
// (e.g. by an agent) without a browser session. Uses the service role key, so
// keep that key server-side and never commit it.
import { readFileSync } from "node:fs"

import { createClient } from "@supabase/supabase-js"

function loadEnvLocal() {
  try {
    const content = readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    for (const line of content.split("\n")) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
      if (!match) continue
      const [, key, raw] = match
      const value = raw.replace(/^(["'])(.*)\1$/, "$2")
      if (!(key in process.env)) process.env[key] = value
    }
  } catch {
    // No .env.local — fall back to the shell environment.
  }
}

loadEnvLocal()

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (server-only).",
  )
  process.exit(1)
}

const supabase = createClient(url, key, { auth: { persistSession: false } })
const { data, error } = await supabase
  .from("issue_reports")
  .select("id,user_id,type,title,body,page_url,created_at")
  .order("created_at", { ascending: false })
  .limit(100)

if (error) {
  console.error(`Could not fetch reports: ${error.message}`)
  process.exit(1)
}

const reports = data ?? []
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(reports, null, 2))
} else {
  if (reports.length === 0) console.log("No reports yet.")
  for (const report of reports) {
    console.log(
      `[${report.type === "bug" ? "BUG" : "FEATURE"}] ${report.title} — ${report.created_at}`,
    )
    if (report.body) console.log(`  ${report.body.replace(/\n/g, "\n  ")}`)
    if (report.page_url) console.log(`  page: ${report.page_url}`)
    console.log(`  id: ${report.id}`)
  }
}
