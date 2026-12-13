import { describe, expect, it, vi, beforeEach } from "vitest"

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), failSelect: false }))

type SelectResult = { data: unknown[] | null; error: { message: string } | null }

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    rpc: mocks.rpc,
    from: () => ({
      select: () => {
        const result: SelectResult = mocks.failSelect
          ? { data: null, error: { message: "Network error" } }
          : { data: [], error: null }
        return {
          order: () => Promise.resolve(result),
          then: (
            onFulfilled?: (value: SelectResult) => unknown,
            onRejected?: (reason: unknown) => unknown,
          ) => Promise.resolve(result).then(onFulfilled, onRejected),
        }
      },
    }),
  }),
}))

const CONFLICT_MESSAGE =
  "This project changed on another device. Reload the latest version before editing."

/** Lets the in-flight flushWrites cycle (rejection → catch → status) settle. */
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

type RpcArgs = { p_project?: { id?: string; name?: string } }

function writesFor(projectName: string) {
  return mocks.rpc.mock.calls.filter(
    ([, args]) => (args as RpcArgs | undefined)?.p_project?.name === projectName,
  )
}

describe("sync conflict handling", () => {
  // lib/tasks.ts keeps projects and the write queue in module state; a fresh
  // module per test keeps the two scenarios independent.
  beforeEach(() => {
    vi.resetModules()
    mocks.rpc.mockReset()
    mocks.failSelect = false
  })

  it("drops the conflicted write and never replays it with the refreshed revision", async () => {
    const { addProject, loadProjectsFromSupabase, retryPendingWrites } = await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")
    expect(mocks.rpc).toHaveBeenCalledTimes(1)

    // The next save hits a revision conflict on another device.
    mocks.rpc.mockRejectedValueOnce({ message: CONFLICT_MESSAGE })
    addProject("Work")
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2))
    await settle()

    // Retry refreshes from Supabase instead of replaying the stale snapshot.
    mocks.rpc.mockResolvedValue({ data: 2, error: null })
    retryPendingWrites("user-1")
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(3))

    expect(writesFor("Work")).toHaveLength(1)
    expect(writesFor("Inbox").length).toBeGreaterThanOrEqual(2)
  })

  it("keeps queued writes on a non-conflict error and replays them on retry", async () => {
    const { addProject, loadProjectsFromSupabase, retryPendingWrites } = await import("./tasks")
    mocks.rpc.mockResolvedValueOnce({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")

    mocks.rpc.mockRejectedValueOnce(new Error("Network hiccup"))
    addProject("Work")
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2))
    await settle()

    mocks.rpc.mockResolvedValueOnce({ data: 2, error: null })
    retryPendingWrites("user-1")
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(3))

    // The failed attempt plus the successful replay — the queue is kept.
    expect(writesFor("Work")).toHaveLength(2)
  })

  it("keeps another project's queued write when one project conflicts", async () => {
    const { addProject, loadProjectsFromSupabase } = await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")

    // Two edits in the same flush cycle: "Work" conflicts, "Home" must still save.
    mocks.rpc.mockImplementation(async (_fn: string, args: RpcArgs) => {
      if (args.p_project?.name === "Work") throw { message: CONFLICT_MESSAGE }
      return { data: 2, error: null }
    })
    addProject("Work")
    addProject("Home")
    await vi.waitFor(() => expect(writesFor("Home")).toHaveLength(1))
    await settle()

    expect(writesFor("Work")).toHaveLength(1)
    expect(writesFor("Home")).toHaveLength(1)
  })

  it("keeps known revisions when a reload fails, so the next edit updates instead of inserting", async () => {
    const { getProjects, loadProjectsFromSupabase, renameProject } = await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")

    const inbox = getProjects()[0]
    expect(inbox).toBeDefined()

    // A failed reload must not wipe the revision that was loaded before it.
    mocks.failSelect = true
    await expect(loadProjectsFromSupabase("user-1")).rejects.toBeDefined()
    mocks.failSelect = false

    mocks.rpc.mockClear()
    mocks.rpc.mockResolvedValue({ data: 2, error: null })
    renameProject(inbox.id, "Renamed inbox")

    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    const [, args] = mocks.rpc.mock.calls[0] as [string, { p_expected_revision: number | null }]
    expect(args.p_expected_revision).toBe(1)
  })

  it("writes the target project before the source when moving a task", async () => {
    const { addProject, addTask, getProjects, loadProjectsFromSupabase, moveTask } =
      await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 3, error: null })
    await loadProjectsFromSupabase("user-1")

    const inboxId = getProjects()[0].id
    const workId = addProject("Work")
    const taskId = addTask(inboxId, {
      title: "Move me",
      priority: 4,
      start: "2026-11-15",
      due: null,
      status: "todo",
    })
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(3))
    await settle()

    mocks.rpc.mockClear()
    moveTask(inboxId, workId, taskId)
    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2))

    const ids = mocks.rpc.mock.calls.map(([, args]) => (args as Required<RpcArgs>).p_project.id)
    expect(ids).toEqual([workId, inboxId])
  })

  it("skips redundant Supabase fetches in reloadProjectsFromSupabase once loaded", async () => {
    const { loadProjectsFromSupabase, reloadProjectsFromSupabase } = await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")

    mocks.rpc.mockClear()
    mocks.failSelect = true
    // Should resolve immediately from memory without querying Supabase again.
    await expect(reloadProjectsFromSupabase("user-1")).resolves.toBeUndefined()
  })

  it("coalesces queued writes for the same project while a write is in flight", async () => {
    const { addTask, getProjects, loadProjectsFromSupabase } = await import("./tasks")
    mocks.rpc.mockResolvedValue({ data: 1, error: null })
    await loadProjectsFromSupabase("user-1")

    const inboxId = getProjects()[0].id
    let resolveFirst!: (value: { data: number; error: null }) => void
    mocks.rpc.mockClear()
    mocks.rpc.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve
        }),
    )
    mocks.rpc.mockResolvedValue({ data: 3, error: null })

    // First write starts immediately; next three are queued for the same project and coalesce to one.
    addTask(inboxId, { title: "One", priority: 4, start: "2026-11-15", due: null, status: "todo" })
    addTask(inboxId, { title: "Two", priority: 4, start: "2026-11-15", due: null, status: "todo" })
    addTask(inboxId, { title: "Three", priority: 4, start: "2026-11-15", due: null, status: "todo" })
    addTask(inboxId, { title: "Four", priority: 4, start: "2026-11-15", due: null, status: "todo" })

    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    resolveFirst({ data: 2, error: null })

    await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2))
    await settle()
    expect(mocks.rpc).toHaveBeenCalledTimes(2)
  })
})
