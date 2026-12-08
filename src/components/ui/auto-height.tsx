"use client"

import * as React from "react"
import { motion } from "motion/react"
import { cn } from "cn"

/**
 * 高度随内容变化时平滑过渡，用于内容会切换或增减的弹窗，避免尺寸瞬间跳变。
 * 内部折叠区不要再做高度动画，否则两层动画互相追赶；固定底栏放在外面，随容器底边移动。
 */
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
    <motion.div initial={false} animate={{ height }} transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }} className={cn("overflow-hidden", className)}>
      <div ref={ref}>{children}</div>
    </motion.div>
  )
}
