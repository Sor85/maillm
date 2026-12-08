"use client"

import * as React from "react"
import { motion } from "motion/react"
import { cn } from "cn"

/** 高度随内容变化时以弹簧过渡，用于内容会切换或增减的弹窗，避免尺寸瞬间跳变。 */
export function AutoHeight({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [height, setHeight] = React.useState<number | "auto">("auto")

  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <motion.div initial={false} animate={{ height }} transition={{ type: "spring", stiffness: 420, damping: 38 }} className={cn("overflow-hidden", className)}>
      <div ref={ref}>{children}</div>
    </motion.div>
  )
}
