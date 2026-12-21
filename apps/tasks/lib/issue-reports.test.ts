import { describe, expect, it } from "vitest"

import { IssueReportInputSchema } from "./issue-reports"

describe("IssueReportInputSchema", () => {
  const base = {
    type: "bug" as const,
    title: "Export loses column order",
    body: "",
    pageUrl: "/today",
  }

  it("accepts a valid report and trims the title", () => {
    const parsed = IssueReportInputSchema.safeParse({ ...base, title: "  Export bug  " })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.title).toBe("Export bug")
  })

  it("rejects an empty title, an unknown type and an overlong body", () => {
    expect(IssueReportInputSchema.safeParse({ ...base, title: "   " }).success).toBe(false)
    expect(IssueReportInputSchema.safeParse({ ...base, type: "idea" }).success).toBe(false)
    expect(IssueReportInputSchema.safeParse({ ...base, body: "x".repeat(5001) }).success).toBe(
      false,
    )
  })
})
