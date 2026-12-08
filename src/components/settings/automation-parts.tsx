"use client"

import * as React from "react"
import {
  IconBellRinging,
  IconBell,
  IconBrandDingtalk,
  IconBrandQq,
  IconBrandTelegram,
  IconBrandWechat,
  IconCheck,
  IconFeather,
  IconRobot,
  IconSparkles,
  IconWebhook,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"

const GLYPHS: Record<string, typeof IconWebhook> = {
  telegram: IconBrandTelegram,
  qqbot: IconBrandQq,
  onebot: IconBrandQq,
  webhook: IconWebhook,
  dify: IconRobot,
  coze: IconSparkles,
  wecom: IconBrandWechat,
  dingtalk: IconBrandDingtalk,
  feishu: IconFeather,
  bark: IconBellRinging,
  ntfy: IconBell,
}

export function ChannelGlyph({ type, className }: { type: string; className?: string }) {
  const Icon = GLYPHS[type] ?? IconWebhook
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/75 ring-1 ring-border", className)}>
      <Icon className="size-[18px]" stroke={1.8} />
    </span>
  )
}

/** 标签输入：回车、逗号或失焦时添加，退格删除最后一项。 */
export function TagInput({
  value,
  onChange,
  placeholder,
  id,
  mono,
}: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  id?: string
  mono?: boolean
}) {
  const [draft, setDraft] = React.useState("")
  function commit() {
    const items = draft
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (items.length) onChange([...new Set([...value, ...items])])
    setDraft("")
  }
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input px-1.5 py-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
      {value.map((t) => (
        <span key={t} className={cn("inline-flex items-center gap-0.5 rounded-md bg-muted py-0.5 pr-0.5 pl-1.5 text-[12px] leading-4 ring-1 ring-border/60", mono && "font-mono")}>
          {t}
          <button type="button" aria-label={`移除 ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground">
            <IconX className="size-3" />
          </button>
        </span>
      ))}
      <Input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault()
            commit()
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1))
          }
        }}
        onBlur={commit}
        placeholder={value.length ? "" : placeholder}
        autoComplete="off"
        spellCheck={false}
        className={cn("h-6 min-w-[120px] flex-1 border-0 bg-transparent px-1 text-[12.5px] shadow-none focus-visible:ring-0 dark:bg-transparent", mono && "font-mono")}
      />
    </div>
  )
}

/** 多选或单选的选项块，选中时显示勾号。 */
export function OptionChip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] ring-1 transition",
        active ? "bg-accent font-medium text-accent-foreground ring-foreground/40" : "bg-muted/40 text-foreground/80 ring-border hover:bg-muted"
      )}
    >
      {color && <span className="size-2.5 rounded-[3px]" style={{ background: color }} />}
      {children}
      {active && <IconCheck className="size-3.5" stroke={2.5} />}
    </button>
  )
}

export function toggleIn<T>(list: T[], v: T) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}
