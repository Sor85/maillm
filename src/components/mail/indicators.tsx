"use client"

import * as React from "react"
import { cn } from "cn"
import { CATEGORY_MAP, categoryColor } from "@/lib/categories"
import type { MailCategory } from "@/lib/db/schema"

export function CategoryDot({ category, className }: { category?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ background: categoryColor(category) }}
    />
  )
}

export function CategoryBadge({ category, className }: { category?: string | null; className?: string }) {
  const c = CATEGORY_MAP[(category ?? "other") as MailCategory] ?? CATEGORY_MAP.other
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium text-foreground/80",
        className
      )}
      style={{ background: `color-mix(in oklab, ${categoryColor(c.id)} 14%, transparent)` }}
    >
      <CategoryDot category={c.id} className="size-1.5" />
      {c.label}
    </span>
  )
}

/** 五格重要度条：按 importance 点亮，4 以上用强调色。 */
/** 重要度信号条；compact 用于邮件列表行内，与文字基线对齐 */
export function ImportanceMeter({
  value,
  compact,
  className,
}: {
  value?: number | null
  compact?: boolean
  className?: string
}) {
  if (!value) return null
  const hot = value >= 4
  return (
    <span className={cn("inline-flex items-end", compact ? "gap-px" : "gap-[2px]", className)} title={`重要度 ${value}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn("rounded-full transition-colors", compact ? "w-[2px]" : "w-[3px]")}
          style={{
            height: compact ? 2 + i * 1.6 : 4 + i * 2,
            background:
              i <= value
                ? hot
                  ? "var(--status-critical)"
                  : "color-mix(in oklab, var(--foreground) 55%, transparent)"
                : "color-mix(in oklab, var(--foreground) 12%, transparent)",
          }}
        />
      ))}
    </span>
  )
}

export function Sparkline({
  values,
  color = "var(--series-1)",
  width = 88,
  height = 28,
}: {
  values: number[]
  color?: string
  width?: number
  height?: number
}) {
  const max = Math.max(1, ...values)
  const gap = 2
  const bw = (width - gap * (values.length - 1)) / values.length
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      {values.map((v, i) => {
        const h = Math.max(2, (v / max) * (height - 2))
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={Math.min(2, bw / 2)}
            fill={v ? color : "color-mix(in oklab, var(--foreground) 10%, transparent)"}
            opacity={v ? 0.35 + 0.65 * (i / Math.max(1, values.length - 1)) : 1}
          />
        )
      })}
    </svg>
  )
}

export function Ring({
  value,
  size = 44,
  stroke = 5,
  color = "var(--primary)",
  children,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  children?: React.ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke="color-mix(in oklab, var(--foreground) 9%, transparent)" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      {children && <div className="absolute inset-0 flex items-center justify-center">{children}</div>}
    </div>
  )
}

/** AI 标记：默认实色四角星（继承 currentColor）；gradient 仅用于 AI 卡片标题。 */
export function AISpark({ className, gradient }: { className?: string; gradient?: boolean }) {
  const id = `ai-spark-${React.useId().replace(/:/g, "")}`
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4 text-ai", className)} aria-hidden>
      {gradient && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--ai-from)" />
            <stop offset="0.55" stopColor="var(--ai-via)" />
            <stop offset="1" stopColor="var(--ai-to)" />
          </linearGradient>
        </defs>
      )}
      <path
        fill={gradient ? `url(#${id})` : "currentColor"}
        d="M12 2.5c.4 0 .7.3.8.6l1.2 3.9a4 4 0 0 0 2.6 2.6l3.9 1.2a.8.8 0 0 1 0 1.6l-3.9 1.2a4 4 0 0 0-2.6 2.6l-1.2 3.9a.8.8 0 0 1-1.6 0l-1.2-3.9a4 4 0 0 0-2.6-2.6l-3.9-1.2a.8.8 0 0 1 0-1.6l3.9-1.2A4 4 0 0 0 10 7l1.2-3.9c.1-.3.4-.6.8-.6Z"
      />
    </svg>
  )
}
