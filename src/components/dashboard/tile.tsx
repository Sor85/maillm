"use client"

import { motion } from "motion/react"
import { cn } from "cn"

export const fadeUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
}

/** 概览页卡片：统一的入场动画与面板样式；ai 为 true 时使用 AI 渐变描边。 */
export function Tile({ className, delay = 0, ai, children }: { className?: string; delay?: number; ai?: boolean; children: React.ReactNode }) {
  return (
    <motion.section
      {...fadeUp}
      transition={{ type: "spring", stiffness: 260, damping: 30, delay }}
      className={cn("relative overflow-hidden p-5", ai ? "rounded-2xl ai-border shadow-[var(--panel-shadow)]" : "panel", className)}
    >
      {children}
    </motion.section>
  )
}
