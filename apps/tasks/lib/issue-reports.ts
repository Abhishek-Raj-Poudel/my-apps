import { z } from "zod"

import { createClient } from "@/lib/supabase/client"

export const IssueReportInputSchema = z.object({
  type: z.enum(["bug", "feature"]),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(5000),
  pageUrl: z.string().max(300),
})

export type IssueReportInput = z.infer<typeof IssueReportInputSchema>
export type IssueReportType = IssueReportInput["type"]

export interface IssueReport {
  id: string
  userId: string
  type: IssueReportType
  title: string
  body: string
  pageUrl: string | null
  createdAt: string
}

interface IssueReportRow {
  id: string
  user_id: string
  type: IssueReportType
  title: string
  body: string | null
  page_url: string | null
  created_at: string
}

function fromRow(row: IssueReportRow): IssueReport {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    body: row.body ?? "",
    pageUrl: row.page_url,
    createdAt: row.created_at,
  }
}

/** All reports, newest first. RLS gives every signed-in user read access. */
export async function listIssueReports(): Promise<IssueReport[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("issue_reports")
    .select("id,user_id,type,title,body,page_url,created_at")
    .order("created_at", { ascending: false })
    .limit(100)

  if (error) throw error
  return (data ?? []).map((row) => fromRow(row as IssueReportRow))
}

/** Insert a report attributed to the signed-in user; RLS enforces ownership. */
export async function submitIssueReport(input: IssueReportInput): Promise<void> {
  const parsed = IssueReportInputSchema.parse(input)
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Sign in to submit a report.")

  const { error } = await supabase.from("issue_reports").insert({
    user_id: user.id,
    type: parsed.type,
    title: parsed.title,
    body: parsed.body,
    page_url: parsed.pageUrl || null,
  })
  if (error) throw error
}
