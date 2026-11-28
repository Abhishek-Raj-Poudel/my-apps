import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

export interface Habit {
  id: number
  name: string
  min: number
  ideal: number
  goal: number
  start: string
  pts: Record<string, number>
  done: Record<string, number>
  undo: string | null
}

export interface HabitInput {
  name: string
  min: number
  ideal: number
  goal: number
  start: string
}

export const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export const todayKey = (): string => dateKey(new Date())

export function habitDays(h: Habit): string[] {
  const days: string[] = []
  const start = new Date(`${h.start}T00:00:00`)
  const end = new Date(`${todayKey()}T00:00:00`)
  const cur = new Date(start)
  while (cur <= end) {
    days.push(dateKey(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return days
}

export type Level = "z" | "p" | "m" | "i" | "g"

export function levelOf(h: Habit, n: number): Level {
  if (n <= 0) return "z"
  if (n >= h.goal) return "g"
  if (n >= h.ideal) return "i"
  if (n >= h.min) return "m"
  return "p"
}

export function chainOf(h: Habit): number {
  const days = [...habitDays(h)].reverse()
  let chain = 0
  for (const d of days) {
    if ((h.pts[d] ?? 0) > 0) chain += 1
    else break
  }
  return chain
}

const snapshot = (h: Habit): string => JSON.stringify({ p: h.pts, d: h.done })

function addReps(
  h: Habit,
  date: string,
  reps: number
): { pts: Record<string, number> } {
  const pts = { ...h.pts }
  for (let k = 0; k < reps; k += 1) {
    if ((pts[date] ?? 0) > 0) {
      const earlier = habitDays(h)
        .filter((d) => d < date)
        .reverse()
        .find((d) => (pts[d] ?? 0) < h.min)
      const target = earlier ?? date
      pts[target] = (pts[target] ?? 0) + 1
    } else {
      pts[date] = (pts[date] ?? 0) + 1
    }
  }
  return { pts }
}

interface HabitsState {
  habits: Habit[]
  addHabit: (input: HabitInput) => void
  logReps: (id: number, date: string, reps: number) => void
  addReps: (id: number, date: string, reps: number) => void
  setReps: (id: number, date: string, reps: number) => void
  undoHabit: (id: number) => void
  deleteHabit: (id: number) => void
}

export const useHabitsStore = create<HabitsState>()(
  persist(
    (set) => ({
      habits: [],
      addHabit: ({ name, min, ideal, goal, start }) =>
        set((s) => ({
          habits: [
            ...s.habits,
            { id: Date.now(), name, min, ideal, goal, start, pts: {}, done: {}, undo: null },
          ],
        })),
      logReps: (id, date, reps) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h
            const done = { ...h.done, [date]: (h.done[date] ?? 0) + reps }
            const { pts } = addReps({ ...h, done }, date, reps)
            return { ...h, done, pts, undo: snapshot(h) }
          }),
        })),
      addReps: (id, date, reps) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h
            const { pts } = addReps(h, date, reps)
            return { ...h, pts, undo: snapshot(h) }
          }),
        })),
      setReps: (id, date, reps) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h
            return { ...h, pts: { ...h.pts, [date]: reps }, undo: snapshot(h) }
          }),
        })),
      undoHabit: (id) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h
            const snap = h.undo ? JSON.parse(h.undo) : null
            if (!snap) return h
            return { ...h, pts: snap.p ?? {}, done: snap.d ?? {}, undo: null }
          }),
        })),
      deleteHabit: (id) =>
        set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),
    }),
    {
      name: "nzd-habits-v1",
      storage: createJSONStorage(() => localStorage),
    }
  )
)
