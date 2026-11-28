"use client"

import { useState } from "react"
import { Calendar } from "@repo/ui/calendar"
import {
  useHabitsStore,
  chainOf,
  dateKey,
  habitDays,
  levelOf,
  todayKey,
  type Habit,
} from "@/lib/habits-store"

const levelColor: Record<string, string> = {
  z: "var(--nzd-z)",
  p: "var(--nzd-p)",
  m: "var(--nzd-m)",
  i: "var(--nzd-i)",
  g: "var(--nzd-g)",
}

function HabitCard({
  habit,
  selectedDate,
  message,
  showAll,
  onPick,
  onLog,
  onAdd,
  onSet,
  onUndo,
  onDelete,
  onToggleShowAll,
}: {
  habit: Habit
  selectedDate: string | null
  message?: string
  showAll: boolean
  onPick: (id: number, date: string) => void
  onLog: (id: number, date: string, reps: number) => void
  onAdd: (id: number, date: string, reps: number) => void
  onSet: (id: number, date: string, reps: number) => void
  onUndo: (id: number) => void
  onDelete: (id: number) => void
  onToggleShowAll: (id: number) => void
}) {
  const [reps, setReps] = useState("")
  const [setVal, setSetVal] = useState("")
  const [confirming, setConfirming] = useState(false)

  const today = todayKey()
  const days = habitDays(habit)
  const tp = habit.pts[today] ?? 0
  const level = levelOf(habit, tp)
  const pct = Math.min(100, (tp / Math.max(1, habit.min)) * 100)
  const chain = chainOf(habit)
  const zeros = days.filter((d) => (habit.pts[d] ?? 0) <= 0 && d !== today).length
  const gaps = days.filter((d) => (habit.pts[d] ?? 0) < habit.min && d !== today).length
  const shown = showAll ? days : days.slice(-28)
  const firstDay = shown[0] ?? today
  const firstDow = new Date(`${firstDay}T00:00:00`).getDay()
  const doneToday = habit.done[today] ?? 0
  const editing = selectedDate

  return (
    <div className="rounded-2xl border border-[var(--nzd-bd)] bg-[var(--nzd-card)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[18px] font-[650]">{habit.name}</div>
          <div className="text-[13px] text-[var(--nzd-mut)]">
            Chain: {chain} day{chain === 1 ? "" : "s"} · {zeros} zero day
            {zeros === 1 ? "" : "s"}
          </div>
        </div>
        <div className="text-[13px] text-[var(--nzd-mut)]">
          min {habit.min} · ideal {habit.ideal} · goal {habit.goal}
        </div>
      </div>

      <div className="mt-2.5 h-[10px] overflow-hidden rounded-[6px] bg-[var(--nzd-z)]">
        <div
          className="h-full rounded-[6px]"
          style={{ width: `${pct}%`, backgroundColor: levelColor[level] }}
        />
      </div>
      <div className="mt-0.5 text-[15px] font-semibold">Done today: {doneToday} reps</div>
      <div className="mt-0.5 text-[13px] text-[var(--nzd-mut)]">
        Today&apos;s box: {tp} / {habit.min} {tp >= habit.min ? "✓" : ""}
        {gaps > 0 ? ` · ${gaps} earlier day${gaps === 1 ? "" : "s"} under min` : ""}
      </div>

      <div className="mt-2.5 flex gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          placeholder="Reps done"
          className="min-w-0 flex-1 rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
        />
        <button
          type="button"
          onClick={() => {
            const n = parseInt(reps, 10)
            if (n > 0) onLog(habit.id, today, n)
          }}
          className="cursor-pointer rounded-[10px] border-0 bg-[var(--nzd-ac)] px-3.5 py-2 font-semibold text-[var(--nzd-acx)]"
        >
          Log
        </button>
      </div>

      <div className="mt-2 min-h-[18px] text-[13px] text-[var(--nzd-mut)]">{message}</div>

      <div className="mt-3 grid grid-cols-7 gap-[5px]">
        {Array.from({ length: firstDow }, (_, i) => (
          <div key={`pad-${i}`} className="aspect-square rounded-[8px] bg-[var(--nzd-z)]" />
        ))}
        {shown.map((d) => {
          const n = habit.pts[d] ?? 0
          const lvl = levelOf(habit, n)
          const isSel = selectedDate === d
          const isToday = d === today
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(habit.id, d)}
              className="aspect-square rounded-[8px] flex flex-col items-center justify-center border"
              style={{
                backgroundColor:
                  lvl === "z"
                    ? "var(--nzd-z)"
                    : lvl === "p"
                      ? "var(--nzd-p)"
                      : lvl === "m"
                        ? "var(--nzd-m)"
                        : lvl === "i"
                          ? "var(--nzd-i)"
                          : "var(--nzd-g)",
                color: lvl === "z" ? "var(--nzd-mut)" : lvl === "i" || lvl === "g" ? "#fff" : "#1d1d1b",
                border: isSel ? "2px solid var(--nzd-tx)" : "2px solid transparent",
                outline: isToday ? "2px dashed var(--nzd-mut)" : undefined,
                outlineOffset: isToday ? 1 : undefined,
              }}
            >
              <span className="text-[13px] font-[650]">{n}</span>
              <small className="text-[9px] font-medium opacity-70">{d.slice(8)}</small>
            </button>
          )
        })}
      </div>

      {editing && (
        <div className="mt-2.5 rounded-[12px] border border-[var(--nzd-bd)] p-2.5">
          <label className="mb-1 block text-[12px] text-[var(--nzd-mut)]">
            {editing}: {(habit.done[editing] ?? 0)} reps logged · add more (spreads to earlier days
            under min)
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              placeholder="Reps"
              className="min-w-0 flex-1 rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
            />
            <button
              type="button"
              onClick={() => {
                const n = parseInt(reps, 10)
                if (n > 0) onAdd(habit.id, editing, n)
              }}
              className="cursor-pointer rounded-[10px] border-0 bg-[var(--nzd-ac)] px-3.5 py-2 font-semibold text-[var(--nzd-acx)]"
            >
              Add
            </button>
          </div>
          <label className="mt-2 mb-1 block text-[12px] text-[var(--nzd-mut)]">
            Or set this day exactly to
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={setVal}
              onChange={(e) => setSetVal(e.target.value)}
              className="min-w-0 flex-1 rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
            />
            <button
              type="button"
              onClick={() => {
                const n = parseInt(setVal, 10)
                if (!Number.isNaN(n)) onSet(habit.id, editing, n)
              }}
              className="cursor-pointer rounded-[10px] border-0 bg-[var(--nzd-ac)] px-3.5 py-2 font-semibold text-[var(--nzd-acx)]"
            >
              Set
            </button>
          </div>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between">
        {days.length > 28 ? (
          <button
            type="button"
            onClick={() => onToggleShowAll(habit.id)}
            className="cursor-pointer rounded-[10px] border-0 bg-transparent px-2 py-1.5 text-[13px] font-medium text-[var(--nzd-mut)]"
          >
            {showAll ? "Show last 28" : `Show all ${days.length} days`}
          </button>
        ) : habit.undo ? (
          <button
            type="button"
            onClick={() => onUndo(habit.id)}
            className="cursor-pointer rounded-[10px] border-0 bg-transparent px-2 py-1.5 text-[13px] font-medium text-[var(--nzd-mut)]"
          >
            Undo
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => {
            if (confirming) onDelete(habit.id)
            else setConfirming(true)
          }}
          className="cursor-pointer rounded-[10px] border-0 bg-transparent px-2 py-1.5 text-[13px] font-medium text-[var(--nzd-mut)]"
        >
          {confirming ? "Tap again to delete" : "Delete"}
        </button>
      </div>
    </div>
  )
}

export default function Home() {
  const habits = useHabitsStore((s) => s.habits)
  const addHabit = useHabitsStore((s) => s.addHabit)
  const logReps = useHabitsStore((s) => s.logReps)
  const addReps = useHabitsStore((s) => s.addReps)
  const setReps = useHabitsStore((s) => s.setReps)
  const undoHabit = useHabitsStore((s) => s.undoHabit)
  const deleteHabit = useHabitsStore((s) => s.deleteHabit)

  const today = todayKey()
  const [selected, setSelected] = useState<{ id: number; date: string } | null>(null)
  const [messages, setMessages] = useState<Record<number, string>>({})
  const [showAllMap, setShowAllMap] = useState<Record<number, boolean>>({})
  const [name, setName] = useState("")
  const [min, setMin] = useState("")
  const [ideal, setIdeal] = useState("")
  const [goal, setGoal] = useState("")
  const [start, setStart] = useState("")
  const [addMsg, setAddMsg] = useState("")

  const handleAddHabit = () => {
    const habitName = name.trim()
    const bareMin = parseInt(min, 10)
    const optIdeal = parseInt(ideal, 10)
    const optGoal = parseInt(goal, 10)
    const startDate = start || today
    if (!habitName || !(bareMin > 0)) {
      setAddMsg("Add a name and a bare min.")
      return
    }
    addHabit({
      name: habitName,
      min: bareMin,
      ideal: Number.isFinite(optIdeal) && optIdeal > 0 ? optIdeal : bareMin,
      goal: Number.isFinite(optGoal) && optGoal > 0 ? optGoal : bareMin,
      start: startDate > today ? today : startDate,
    })
    setName("")
    setMin("")
    setIdeal("")
    setGoal("")
    setStart("")
    setAddMsg("")
  }

  const toggleShowAll = (id: number) =>
    setShowAllMap((m) => ({ ...m, [id]: !m[id] }))

  return (
    <main className="mx-auto w-full max-w-[520px] px-4 py-4">
      <h1 className="mt-1 text-[22px] font-bold mb-1">No Zero Days</h1>
      <p className="mb-4 text-[14px] text-[var(--nzd-mut)]">Extra reps today can patch any earlier day.</p>

      <div className="mb-3.5 flex flex-wrap gap-2.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nzd-mut)]">
          <span className="inline-block h-[10px] w-[10px] rounded-[3px] bg-[var(--nzd-z)]" />
          zero
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nzd-mut)]">
          <span className="inline-block h-[10px] w-[10px] rounded-[3px] bg-[var(--nzd-p)]" />
          partial
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nzd-mut)]">
          <span className="inline-block h-[10px] w-[10px] rounded-[3px] bg-[var(--nzd-m)]" />
          bare min
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nzd-mut)]">
          <span className="inline-block h-[10px] w-[10px] rounded-[3px] bg-[var(--nzd-i)]" />
          ideal
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--nzd-mut)]">
          <span className="inline-block h-[10px] w-[10px] rounded-[3px] bg-[var(--nzd-g)]" />
          goal
        </span>
      </div>

      <div className="mb-3.5 flex flex-col gap-3.5">
        {habits.length === 0 && (
          <p className="text-[13px] text-[var(--nzd-mut)]">No habits yet. Add your first below.</p>
        )}
        {habits.map((h) => (
          <HabitCard
            key={h.id}
            habit={h}
            selectedDate={selected && selected.id === h.id ? selected.date : null}
            message={messages[h.id]}
            showAll={!!showAllMap[h.id]}
            onPick={(id, date) => setSelected({ id, date })}
            onLog={(id, date, reps) => {
              logReps(id, date, reps)
              setMessages((m) => ({ ...m, [id]: `${reps} reps logged on ${date}` }))
            }}
            onAdd={(id, date, reps) => {
              addReps(id, date, reps)
              setMessages((m) => ({ ...m, [id]: `${reps} reps added to ${date}` }))
            }}
            onSet={(id, date, reps) => {
              setReps(id, date, reps)
              setMessages((m) => ({ ...m, [id]: `Set ${date} to ${reps}` }))
            }}
            onUndo={(id) => {
              undoHabit(id)
              setMessages((m) => ({ ...m, [id]: "Undone" }))
            }}
            onDelete={deleteHabit}
            onToggleShowAll={toggleShowAll}
          />
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--nzd-bd)] bg-[var(--nzd-card)] p-3.5">
        <div className="mb-2 text-[18px] font-[650]">New habit</div>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Habit name (e.g. Pushups)"
          className="mb-2 w-full rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
        />
        <div className="grid grid-cols-3 gap-2 my-2">
          <div>
            <label className="mb-1 block text-[12px] text-[var(--nzd-mut)]">Bare min</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={min}
              onChange={(e) => setMin(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] text-[var(--nzd-mut)]">Ideal</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={ideal}
              onChange={(e) => setIdeal(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] text-[var(--nzd-mut)]">Goal</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--nzd-bd)] bg-[var(--nzd-bg)] px-2.5 py-2 text-[var(--nzd-tx)]"
            />
          </div>
        </div>
        <label className="mb-1 block text-[12px] text-[var(--nzd-mut)]">Start date (go back to patch old gaps)</label>
        <div className="mb-2">
          <Calendar
            mode="single"
            selected={start ? new Date(`${start}T00:00:00`) : undefined}
            onSelect={(selected) => {
              if (selected) setStart(dateKey(selected))
            }}
          />
        </div>
        <button
          type="button"
          onClick={handleAddHabit}
          className="w-full rounded-[10px] border-0 bg-[var(--nzd-ac)] py-[10px] px-3.5 font-semibold text-[var(--nzd-acx)]"
        >
          Add habit
        </button>
        <div className="mt-2 min-h-[18px] text-[13px] text-[var(--nzd-mut)]">{addMsg}</div>
      </div>
    </main>
  )
}
