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
import { motion } from "motion/react"
import { IconFilter, IconMailDown, IconSend } from "@tabler/icons-react"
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

function FlowNode({ icon: Icon, color, title, sub, children }: { icon: typeof IconWebhook; color: string; title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-card px-3 py-2.5 ring-1 ring-border/70">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ color, background: `color-mix(in oklab, ${color} 13%, transparent)` }}>
        <Icon className="size-[18px]" stroke={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium">{title}</span>
        <span className="block truncate text-[11.5px] text-muted-foreground">{sub}</span>
      </span>
      {children}
    </div>
  )
}

function FlowLink({ active, delay }: { active: boolean; delay: number }) {
  return (
    <div className="relative mx-1 hidden h-px w-10 shrink-0 self-center bg-[repeating-linear-gradient(90deg,var(--border)_0_4px,transparent_4px_7px)] sm:block">
      {active && (
        <motion.span
          className="absolute top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-ai"
          initial={{ left: "0%", opacity: 0 }}
          animate={{ left: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.6, delay }}
        />
      )}
    </div>
  )
}

/** 自动化流程示意：新邮件 → 规则匹配 → 推送通道，节点上显示当前数量；有启用的规则和通道时连线上有流动的点。 */
export function AutomationFlow({ rules, enabledRules, channelTypes }: { rules: number; enabledRules: number; channelTypes: string[] }) {
  const live = enabledRules > 0 && channelTypes.length > 0
  return (
    <div className="mt-6 flex flex-col gap-2 rounded-2xl bg-muted/30 p-3 ring-1 ring-border/60 sm:flex-row sm:items-stretch sm:gap-0">
      <FlowNode icon={IconMailDown} color="var(--series-1)" title="新邮件" sub="增量同步与 AI 分析后" />
      <FlowLink active={live} delay={0} />
      <FlowNode icon={IconFilter} color="var(--series-7)" title="规则匹配" sub={rules ? `${enabledRules} / ${rules} 条启用` : "尚无规则"} />
      <FlowLink active={live} delay={0.8} />
      <FlowNode icon={IconSend} color="var(--series-3)" title="推送通道" sub={channelTypes.length ? `${channelTypes.length} 个已启用` : "尚无通道"}>
        {channelTypes.length > 0 && (
          <span className="flex shrink-0 -space-x-1.5">
            {[...new Set(channelTypes)].slice(0, 3).map((t) => (
              <ChannelGlyph key={t} type={t} className="size-6 rounded-full bg-card ring-2 ring-card [&_svg]:size-3.5" />
            ))}
          </span>
        )}
      </FlowNode>
    </div>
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
