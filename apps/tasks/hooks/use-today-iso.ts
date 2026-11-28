"use client"

import { useSyncExternalStore } from "react"

import { todayISO } from "@/lib/tasks"

function subscribe() {
  return () => {}
}

/**
 * Today's local date (`YYYY-MM-DD`), read after hydration.
 *
 * Reading the clock during render is unstable: with Cache Components enabled,
 * Next.js prerenders Client Components and blocks `new Date()` reads. The server
 * snapshot is empty, which yields no "today" tasks, and the real date is read on
 * the client instead.
 */
export function useTodayISO(): string {
  return useSyncExternalStore(subscribe, todayISO, () => "")
}
