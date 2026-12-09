"use client"

import * as React from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import { format, isToday, isYesterday, startOfDay } from "date-fns"
import { zhCN } from "date-fns/locale"
import { IconArrowBackUp, IconCheck, IconChevronDown, IconClock, IconConfetti, IconMessageReply, IconSunrise } from "@tabler/icons-react"
import { cn } from "cn"
import { useLocalHour, useNow } from "@/hooks/use-client"
import { nextMorning, setAttention, useAttention, type AttentionAction, type AttentionItem } from "@/hooks/use-data"
import { AISpark, Ring } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Tile } from "./tile"

const VISIBLE = 5

function useGreeting() {
  const hour = useLocalHour()
  if (hour === null) return "你好"
  if (hour < 6) return "夜深了"
  if (hour < 11) return "早上好"
  if (hour < 14) return "中午好"
  if (hour < 18) return "下午好"
  return "晚上好"
}

const senderOf = (it: AttentionItem) => it.sourceName || it.fromName || it.fromAddress
const titleOf = (it: AttentionItem) => it.reason || it.subject

function when(t: number) {
  const d = new Date(t)
  if (isToday(d)) return format(d, "HH:mm")
  if (isYesterday(d)) return `昨天 ${format(d, "HH:mm")}`
  return format(d, "M月d日 HH:mm")
}

/** 列表行尾用的短时间：今天显示时刻，其余只显示日期。 */
function shortWhen(t: number) {
  const d = new Date(t)
  if (isToday(d)) return format(d, "HH:mm")
  if (isYesterday(d)) return "昨天"
  return format(d, "M月d日")
}

/** 待处理按重要度、再按到达时间排序：最急的在最上面。 */
function byUrgency(a: AttentionItem, b: AttentionItem) {
  return (b.importance ?? 0) - (a.importance ?? 0) || b.date - a.date
}

function act(it: AttentionItem, a: AttentionAction) {
  setAttention(it.id, a).catch((e) => toast.error("操作失败", { description: (e as Error).message }))
  if (a.action === "done")
    toast.success("已处理", {
      description: titleOf(it),
      action: { label: "撤销", onClick: () => void setAttention(it.id, { action: "undo" }) },
    })
  if (a.action === "snooze")
    toast.message("已推迟到明天早上", {
      description: titleOf(it),
      action: { label: "撤销", onClick: () => void setAttention(it.id, { action: "unsnooze" }) },
    })
}

/**
 * 简报：AI 逐封标记的「需要关注」邮件组成的待办队列，读取实时状态。
 * 上方横向时间轴按到达时间摆放事项，下方为待办列表；回复后自动完成，也可手动勾选或推迟到明天早上。
 * 标题与状态环由剩余事项在本地计算，不调用模型。
 */
export function BriefingCard() {
  const { data, isLoading } = useAttention()
  const greeting = useGreeting()
  const [hover, setHover] = React.useState<number | null>(null)
  const [showAll, setShowAll] = React.useState(false)
  const [showDone, setShowDone] = React.useState(false)

  const items = data?.items ?? []
  const open = items.filter((i) => i.status === "open").sort(byUrgency)
  const snoozed = items.filter((i) => i.status === "snoozed").sort(byUrgency)
  const done = items.filter((i) => i.status === "done").sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  const pending = [...open, ...snoozed]
  const visible = showAll ? pending : pending.slice(0, VISIBLE)
  const urgent = open.some((i) => (i.importance ?? 0) >= 5)
  const tone = !open.length ? "var(--status-good)" : urgent ? "var(--status-critical)" : open.length > 3 ? "var(--status-warning)" : "var(--ai)"

  return (
    <Tile ai className="col-span-full flex flex-col p-0 lg:col-span-2">
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full opacity-[0.13] blur-3xl ai-glow" />

      <div className="relative flex items-center gap-4 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <IconSunrise className="size-4" stroke={1.75} />
            {greeting} · 收件箱简报
          </div>
          {isLoading ? <Skeleton className="h-9 w-2/3" /> : <Headline open={open} snoozed={snoozed.length} done={done.length} backfilling={!!data?.backfilling} />}
        </div>
        {items.length > 0 && (
          <Ring value={done.length / items.length} size={56} stroke={5} color={tone}>
            <span className="text-[13px] font-semibold tabular-nums">
              {done.length}
              <span className="font-normal text-muted-foreground">/{items.length}</span>
            </span>
          </Ring>
        )}
      </div>

      <div className="relative px-6 pt-4">
        {isLoading ? <Skeleton className="h-[64px] rounded-xl" /> : items.length > 0 && <TimeStrip items={items} hover={hover} onHover={setHover} tone={tone} />}
      </div>

      <div className="relative flex-1 px-6 pt-3 pb-4">
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-11 rounded-xl shimmer bg-muted/60" />
            ))}
          </div>
        ) : pending.length ? (
          <div className="overflow-hidden rounded-xl bg-background/70 ring-1 ring-border/70">
            <ul className="divide-y divide-border/60">
              <AnimatePresence initial={false}>
                {visible.map((it) => (
                  <Row key={it.id} it={it} hovered={hover === it.id} onHover={setHover} />
                ))}
              </AnimatePresence>
            </ul>
            {pending.length > VISIBLE && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="flex w-full items-center justify-center gap-1 border-t border-border/60 py-2 text-[12px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
              >
                <IconChevronDown className={cn("size-3.5 transition-transform", showAll && "rotate-180")} />
                {showAll ? "收起" : `展开其余 ${pending.length - VISIBLE} 件`}
              </button>
            )}
          </div>
        ) : (
          <AllClear done={done.length} backfilling={!!data?.backfilling} />
        )}

        <AnimatePresence initial={false}>
          {showDone && done.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <ul className="mt-2 divide-y divide-border/50 overflow-hidden rounded-xl ring-1 ring-border/50">
                {done.map((it) => (
                  <Row key={it.id} it={it} hovered={hover === it.id} onHover={setHover} />
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="relative flex items-center gap-2 border-t border-border/70 bg-background/40 px-6 py-2.5 text-[12px] text-muted-foreground">
        <AISpark className="size-3.5" />
        <span className="min-w-0 flex-1 truncate">{data?.backfilling ? "正在判断最近 48 小时的邮件…" : "AI 分析新邮件时判断是否需要处理，回复后自动完成"}</span>
        {done.length > 0 && (
          <button type="button" onClick={() => setShowDone((v) => !v)} className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground">
            <IconCheck className="size-3.5 text-[var(--status-good)]" stroke={2.5} />
            已处理 {done.length}
            <IconChevronDown className={cn("size-3.5 transition-transform", showDone && "rotate-180")} />
          </button>
        )}
      </div>
    </Tile>
  )
}

function Headline({ open, snoozed, done, backfilling }: { open: AttentionItem[]; snoozed: number; done: number; backfilling: boolean }) {
  if (open.length) {
    const top = open[0]
    const hot = (top.importance ?? 0) >= 5
    const color = hot ? "var(--status-critical)" : "var(--ai)"
    return (
      <div className="min-w-0">
        <h2 className="flex items-baseline gap-2 tracking-tight">
          <span className="text-[32px] leading-none font-semibold tabular-nums">{open.length}</span>
          <span className="text-[17px] font-semibold">件待处理</span>
          {snoozed > 0 && <span className="text-[12.5px] font-normal text-muted-foreground">另有 {snoozed} 件推迟到明早</span>}
        </h2>
        <p className="mt-2 flex min-w-0 items-center gap-2 text-[13px]">
          <span className="shrink-0 rounded-md px-1.5 py-px text-[11px] font-medium" style={{ color, background: `color-mix(in oklab, ${color} 12%, transparent)` }}>
            {hot ? "最急" : "优先"}
          </span>
          <span className="truncate text-foreground/85">{titleOf(top)}</span>
        </p>
      </div>
    )
  }
  const cls = "text-[20px] leading-snug font-semibold tracking-tight"
  if (snoozed) return <h2 className={cls}>眼下没有待处理事项，{snoozed} 件推迟到明天早上</h2>
  if (done) return <h2 className={cls}>最近 7 天的 {done} 件重点都处理完了</h2>
  return <h2 className={cn(cls, "text-muted-foreground")}>{backfilling ? "正在整理需要处理的邮件…" : "最近 7 天没有需要处理的邮件"}</h2>
}

function AllClear({ done, backfilling }: { done: number; backfilling: boolean }) {
  return (
    <div className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-[12.5px] text-muted-foreground">
      {backfilling ? (
        <AISpark className="size-6 animate-pulse" />
      ) : (
        <span className="flex size-10 items-center justify-center rounded-full" style={{ color: "var(--status-good)", background: "color-mix(in oklab, var(--status-good) 13%, transparent)" }}>
          {done ? <IconConfetti className="size-5" stroke={1.8} /> : <IconCheck className="size-5" stroke={2} />}
        </span>
      )}
      {backfilling ? "AI 正在挑出需要处理的邮件" : done ? "全部处理完了" : "需要回复、确认或处理的邮件会出现在这里"}
    </div>
  )
}

function Row({ it, hovered, onHover }: { it: AttentionItem; hovered: boolean; onHover: (id: number | null) => void }) {
  const isDone = it.status === "done"
  const isSnoozed = it.status === "snoozed"
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }}
      onMouseEnter={() => onHover(it.id)}
      onMouseLeave={() => onHover(null)}
      className={cn("group relative flex items-center gap-3 px-3 py-2.5 transition-colors", hovered && "bg-muted/60")}
    >
      <button
        type="button"
        aria-label={isDone ? "撤销已处理" : "标记为已处理"}
        onClick={() => act(it, { action: isDone ? "undo" : "done" })}
        className={cn(
          "flex size-[18px] shrink-0 items-center justify-center rounded-full ring-[1.5px] transition",
          isDone ? "bg-[var(--status-good)] text-white ring-[var(--status-good)]" : "text-[var(--status-good)] ring-foreground/20 hover:ring-[var(--status-good)]"
        )}
      >
        <IconCheck className={cn("size-3", !isDone && "opacity-0 group-hover:opacity-70")} stroke={3} />
      </button>
      <Link href={`/inbox?id=${it.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className={cn("min-w-0 flex-1 truncate text-[13px] font-medium", (isDone || isSnoozed) && "text-muted-foreground", isDone && "line-through decoration-foreground/25")}>
          {titleOf(it)}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-muted-foreground">
          {isSnoozed ? (
            <span className="flex items-center gap-1 rounded-md bg-muted px-1.5 py-px">
              <IconClock className="size-3" />
              明早
            </span>
          ) : isDone && it.answered ? (
            <span className="flex items-center gap-1">
              <IconMessageReply className="size-3.5" />
              已回复
            </span>
          ) : null}
          <SenderAvatar name={senderOf(it)} address={it.fromAddress} domain={it.sourceDomain} size={16} />
          <span className="max-w-[96px] truncate">{senderOf(it)}</span>
        </span>
      </Link>
      <span className="relative flex w-12 shrink-0 items-center justify-end">
        <span className={cn("text-[11.5px] whitespace-nowrap text-muted-foreground tabular-nums transition-opacity", !isDone && "group-hover:opacity-0")} title={when(it.date)}>
          {shortWhen(it.date)}
        </span>
        {!isDone && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={isSnoozed ? "取消推迟" : "推迟到明天早上"}
                onClick={() => act(it, isSnoozed ? { action: "unsnooze" } : { action: "snooze", until: nextMorning() })}
                className="absolute right-0 flex size-7 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:bg-background hover:text-foreground hover:shadow-sm focus-visible:opacity-100"
              >
                {isSnoozed ? <IconArrowBackUp className="size-4" /> : <IconClock className="size-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{isSnoozed ? "取消推迟" : "推迟到明天早上 9:00"}</TooltipContent>
          </Tooltip>
        )}
      </span>
    </motion.li>
  )
}

const DOT = 22
const MIN_GAP = 4

/**
 * 横向到达时间轴：从最早事项当天 0 点（至少覆盖 24 小时）到现在，按真实时间比例摆放。
 * 每个事项是一根落在真实到达时间上的细线 + 发件方头像；相邻过近时头像依次右移避让，细线仍指向真实时间。
 * 未处理的头像完整显示，已处理变淡并带勾，推迟带时钟；悬停时与列表互相高亮。
 */
function TimeStrip({ items, hover, onHover, tone }: { items: AttentionItem[]; hover: number | null; onHover: (id: number | null) => void; tone: string }) {
  const now = useNow()
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const sorted = [...items].sort((a, b) => a.date - b.date)
  const end = now ?? sorted[sorted.length - 1].date
  const start = Math.min(startOfDay(sorted[0].date).getTime(), end - 86_400_000)
  const span = Math.max(1, end - start)
  const x = (t: number) => ((Math.min(Math.max(t, start), end) - start) / span) * width

  // 头像中心尽量对准真实时间，与前一个重叠时右移
  const placed: { it: AttentionItem; at: number; center: number }[] = []
  for (const it of sorted) {
    const at = x(it.date)
    const prev = placed.length ? placed[placed.length - 1].center : -Infinity
    placed.push({ it, at, center: Math.min(Math.max(at, prev + DOT + MIN_GAP, DOT / 2), width - DOT / 2) })
  }
  const days: number[] = []
  for (let d = startOfDay(start).getTime(); d <= end; d += 86_400_000) if (d >= start) days.push(d)

  return (
    <div className="select-none">
      <div ref={ref} className="relative h-[52px]">
        <div className="absolute inset-x-0 bottom-[3px] h-px bg-border" />
        {days.map((d) => (
          <div key={d} className="absolute bottom-0 h-[7px] w-px bg-foreground/15" style={{ left: x(d) }} />
        ))}
        <span className="absolute right-0 bottom-0 size-[7px] rounded-full ring-2 ring-card" style={{ background: tone }} />
        {width > 0 && (
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden>
            {placed.map(({ it, at, center }) => (
              <path
                key={it.id}
                d={`M ${center} ${52 - 3 - 18} C ${center} ${52 - 3 - 8}, ${at} ${52 - 3 - 10}, ${at} ${52 - 3}`}
                fill="none"
                strokeWidth={1}
                className={cn("transition-colors", hover === it.id ? "stroke-foreground/50" : "stroke-foreground/15")}
              />
            ))}
          </svg>
        )}
        {width > 0 &&
          placed.map(({ it, center }) => (
            <Tooltip key={it.id}>
              <TooltipTrigger asChild>
                <Link
                  href={`/inbox?id=${it.id}`}
                  aria-label={titleOf(it)}
                  onMouseEnter={() => onHover(it.id)}
                  onMouseLeave={() => onHover(null)}
                  className="absolute bottom-[21px]"
                  style={{ left: center - DOT / 2, zIndex: hover === it.id ? 2 : 1 }}
                >
                  <motion.span
                    animate={{ y: hover === it.id ? -4 : 0, scale: hover === it.id ? 1.1 : 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    className="relative block rounded-full"
                  >
                    <span className={cn("block rounded-full", it.status !== "open" && "opacity-45 grayscale")}>
                      <SenderAvatar name={senderOf(it)} address={it.fromAddress} domain={it.sourceDomain} size={DOT} />
                    </span>
                    {it.status !== "open" && (
                      <span
                        className="absolute -right-0.5 -bottom-0.5 flex size-3 items-center justify-center rounded-full ring-2 ring-card"
                        style={{ background: it.status === "done" ? "var(--status-good)" : "var(--muted-foreground)" }}
                      >
                        {it.status === "done" ? <IconCheck className="size-2 text-white" stroke={4} /> : <IconClock className="size-2 text-white" stroke={3} />}
                      </span>
                    )}
                  </motion.span>
                </Link>
              </TooltipTrigger>
              <TooltipContent>
                <div className="text-xs">
                  <div className="font-medium">{titleOf(it)}</div>
                  <div className="opacity-70">
                    {senderOf(it)} · {when(it.date)}
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          ))}
      </div>
      <div className="relative mt-1.5 h-4 text-[10.5px] text-muted-foreground">
        {days.map((d) => (
          <span key={d} className="absolute whitespace-nowrap" style={{ left: x(d) + 4 }}>
            {isToday(d) ? "今天" : isYesterday(d) ? "昨天" : format(d, "M月d日 EEE", { locale: zhCN })}
          </span>
        ))}
        <span className="absolute right-0">现在</span>
      </div>
    </div>
  )
}
