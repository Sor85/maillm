"use client"

import * as React from "react"
import { GLASS_KEY as KEY } from "@/lib/glass"

/** 顶栏毛玻璃开关：按设备记在 localStorage，默认开启；以 html[data-glass] 驱动样式（见 globals.css 的 glass-bar）。 */
const listeners = new Set<() => void>()

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

const read = () => document.documentElement.dataset.glass !== "off"

export function useGlass() {
  const on = React.useSyncExternalStore(subscribe, read, () => true)
  const set = React.useCallback((next: boolean) => {
    if (next) delete document.documentElement.dataset.glass
    else document.documentElement.dataset.glass = "off"
    try {
      if (next) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, "off")
    } catch {}
    listeners.forEach((l) => l())
  }, [])
  return [on, set] as const
}
