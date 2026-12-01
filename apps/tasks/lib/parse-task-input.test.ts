import { describe, expect, it } from "vitest"

import { parseTaskInput } from "./parse-task-input"

const referenceDate = new Date(2026, 10, 9, 9)

describe("parseTaskInput", () => {
  it("parses a natural language date and removes its token from the title", () => {
    const result = parseTaskInput("Test task on Friday", referenceDate)

    expect(result.title).toBe("Test task")
    expect(result.date).toBe("2026-11-13")
    expect(result.tokens).toContainEqual({
      type: "date",
      start: 10,
      end: 19,
      value: "2026-11-13",
    })
  })

  it("parses priority, project, and labels while retaining only the task title", () => {
    const result = parseTaskInput("Test task on Friday !!1 #Backlog @work", referenceDate)

    expect(result).toMatchObject({
      title: "Test task",
      date: "2026-11-13",
      priority: 1,
      project: "Backlog",
      labels: ["work"],
    })
    expect(result.tokens.map((token) => token.type)).toEqual([
      "date",
      "priority",
      "project",
      "label",
    ])
  })

  it("leaves incomplete tokens in the title", () => {
    const result = parseTaskInput("Write notes !! #Back", referenceDate)

    expect(result.title).toBe("Write notes !!")
    expect(result.project).toBe("Back")
    expect(result.priority).toBeNull()
  })

  it("parses p1..p4 priority tokens and masks them from the title", () => {
    const high = parseTaskInput("Fix the login flow p1", referenceDate)

    expect(high).toMatchObject({ title: "Fix the login flow", priority: 1 })
    expect(high.tokens).toContainEqual({ type: "priority", start: 19, end: 21, value: "p1" })

    const low = parseTaskInput("Write docs p3", referenceDate)

    expect(low).toMatchObject({ title: "Write docs", priority: 3 })
  })

  it("parses an uppercase P2 priority token", () => {
    const result = parseTaskInput("Ship the release P2", referenceDate)

    expect(result).toMatchObject({ title: "Ship the release", priority: 2 })
  })

  it("parses @+N as a date N days from the reference date", () => {
    const result = parseTaskInput("Pay rent @+5", referenceDate)

    expect(result.title).toBe("Pay rent")
    expect(result.date).toBe("2026-11-14")
    expect(result.tokens).toContainEqual({
      type: "date",
      start: 9,
      end: 12,
      value: "2026-11-14",
    })
  })

  it("parses ~ as a start date alongside a due date", () => {
    const offset = parseTaskInput("Start soon ~+3", referenceDate)
    expect(offset.start).toBe("2026-11-12")
    expect(offset.title).toBe("Start soon")

    const both = parseTaskInput("Ship ~tomorrow @+5", referenceDate)
    expect(both.start).toBe("2026-11-10")
    expect(both.date).toBe("2026-11-14")
    expect(both.title).toBe("Ship")
  })

  it("leaves disabled token types untouched", () => {
    const result = parseTaskInput("Task !!1 #Backlog @work", referenceDate, {
      disabledTokens: ["priority", "project", "label"],
    })

    expect(result.title).toBe("Task !!1 #Backlog @work")
    expect(result.priority).toBeNull()
    expect(result.project).toBeNull()
    expect(result.labels).toEqual([])
    expect(result.tokens).toEqual([])
  })
})
