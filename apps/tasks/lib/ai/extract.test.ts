import { afterEach, describe, expect, it, vi } from "vitest"

import { extractDraft } from "./extract"
import type { BrainDumpRequest, DraftItem } from "./schema"

const projects = [
  { id: "p-kucho", name: "Kucho", kind: "regular" as const },
  { id: "p-sujal", name: "Sujal", kind: "regular" as const },
  { id: "p-umrao", name: "Umrao", kind: "regular" as const },
  { id: "p-inbox", name: "Inbox", kind: "inbox" as const },
]

function request(patch: Partial<BrainDumpRequest> = {}): BrainDumpRequest {
  return {
    mode: "draft",
    text: "",
    projects,
    now: "2026-11-17T10:00:00.000Z",
    timezone: "UTC",
    idempotencyKey: "key-1",
    ...patch,
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("extractDraft (mock)", () => {
  it("routes each clear action to its named project", async () => {
    const result = await extractDraft(
      request({
        text: "Fix navbar on Kucho\nfinish product page on Sujal\ncheck server issue on Umrao",
      }),
    )
    expect(result.mode).toBe("draft")
    if (result.mode !== "draft") return
    expect(result.items).toHaveLength(3)
    expect(result.items.map((item) => item.title)).toEqual([
      "Fix navbar",
      "finish product page",
      "check server issue",
    ])
    expect(result.items.map((item) => item.destination)).toEqual([
      { type: "existing", project_id: "p-kucho" },
      { type: "existing", project_id: "p-sujal" },
      { type: "existing", project_id: "p-umrao" },
    ])
  })

  it("sends soft ideas to Inbox without invented dates or priority", async () => {
    const result = await extractDraft(request({ text: "Learn Odin this weekend" }))
    if (result.mode !== "draft") throw new Error("expected a draft")
    expect(result.items[0]).toMatchObject({
      destination: { type: "inbox" },
      due_date: "",
      priority: 4,
    })
  })

  it("proposes one new project for several related items with no match", async () => {
    const result = await extractDraft(request({ text: "Redesign the website\nWrite the docs" }))
    if (result.mode !== "draft") throw new Error("expected a draft")
    expect(result.items).toHaveLength(2)
    const names = new Set(
      result.items
        .filter((item) => item.destination.type === "new_project")
        .map((item) => (item.destination.type === "new_project" ? item.destination.name : "")),
    )
    expect(names.size).toBe(1)
  })

  it("updates an existing draft item on a follow-up without duplicating it", async () => {
    const draft: DraftItem[] = [
      {
        draft_id: "d1",
        title: "Build homepage",
        description: "",
        destination: { type: "existing", project_id: "p-kucho" },
        due_date: "",
        priority: 4,
        confidence: 0.9,
        original_text: "Build homepage",
      },
    ]
    const result = await extractDraft(
      request({ mode: "followup", text: "make the homepage task high priority", draft }),
    )
    expect(result.mode).toBe("followup")
    if (result.mode !== "followup") return
    expect(result.operations).toEqual([
      { op: "update_item", draft_id: "d1", fields: { priority: 1 } },
    ])
  })
})

describe("extractDraft (provider)", () => {
  it("maps model aliases to owned project ids and zod-validates the result", async () => {
    vi.stubEnv("AI_API_KEY", "test-key")
    const content = JSON.stringify({
      mode: "draft",
      items: [
        {
          draft_id: "a1",
          title: "Fix navbar",
          description: null,
          destination_type: "existing",
          project_alias: "P1",
          new_project_name: null,
          due_date: null,
          priority: 1,
          confidence: 0.9,
          original_text: "Fix navbar on Kucho",
        },
        {
          draft_id: "a2",
          title: "Unknown project",
          description: null,
          destination_type: "existing",
          project_alias: "P99",
          new_project_name: null,
          due_date: null,
          priority: null,
          confidence: 0.4,
          original_text: "Unknown project",
        },
      ],
      operations: [],
    })
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const result = await extractDraft(request({ text: "Fix navbar on Kucho" }))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(result.mode).toBe("draft")
    if (result.mode !== "draft") return
    expect(result.items[0].destination).toEqual({ type: "existing", project_id: "p-kucho" })
    expect(result.items[0].priority).toBe(1)
    expect(result.items[1].destination).toEqual({ type: "inbox" })
    expect(result.items[1].priority).toBe(4)
  })
})
