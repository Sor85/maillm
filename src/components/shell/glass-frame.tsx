"use client"

import * as React from "react"
import { cn } from "cn"

/**
 * 顶栏浮在滚动区上方的布局：测得顶栏高度写入 --bar-h，
 * 由 ScrollArea 的 underBar 给内容和滚动条让位，吸顶元素用它定位到顶栏下方。
 */
export function GlassFrame({ bar, barClassName, className, children }: { bar: React.ReactNode; barClassName?: string; className?: string; children: React.ReactNode }) {
  const frame = React.useRef<HTMLDivElement>(null)
  const barRef = React.useRef<HTMLDivElement>(null)

  React.useLayoutEffect(() => {
    const el = barRef.current
    const root = frame.current
    if (!el || !root) return
    const apply = () => root.style.setProperty("--bar-h", `${el.offsetHeight}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={frame} className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
      <div ref={barRef} className={cn("glass-bar absolute inset-x-0 top-0 z-20 border-b", barClassName)}>
        {bar}
      </div>
      {children}
    </div>
  )
}
