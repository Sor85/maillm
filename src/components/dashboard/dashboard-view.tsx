"use client"

import * as React from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { toast } from "sonner"
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts"
import {
  IconArrowUpRight,
  IconBellRinging,
  IconCalendarDue,
  IconCircleCheck,
  IconFlame,
  IconInbox,
  IconLayoutDashboard,
  IconMailOff,
  IconRefresh,
  IconSpeakerphone,
  IconSunrise,
} from "@tabler/icons-react"
import { cn } from "cn"
import { CATEGORIES, categoryColor } from "@/lib/categories"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { useLocalHour } from "@/hooks/use-client"
import { useAccounts, useDigest, useStats, type DashboardStats, type Digest } from "@/hooks/use-data"
import { AISpark, CategoryDot, Ring } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ActivePill } from "@/components/ui/active-pill"
import { PageHeader } from "@/components/shell/page-header"
import { Onboarding } from "./onboarding"

const fadeUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
}

function Tile({ className, delay = 0, ai, children }: { className?: string; delay?: number; ai?: boolean; children: React.ReactNode }) {
  return (
    <motion.section
      {...fadeUp}
      transition={{ type: "spring", stiffness: 260, damping: 30, delay }}
      className={cn(
        "relative overflow-hidden p-5",
        ai ? "rounded-2xl ai-border shadow-[var(--panel-shadow)]" : "panel",
        className
      )}
    >
      {children}
    </motion.section>
  )
}

function TileTitle({ icon, children, extra }: { icon?: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {icon && <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>}
      <h2 className="flex-1 text-[13px] font-semibold tracking-tight">{children}</h2>
      {extra}
    </div>
  )
}

function useGreeting() {
  const hour = useLocalHour()
  if (hour === null) return "你好"
  if (hour < 6) return "夜深了"
  if (hour < 11) return "早上好"
  if (hour < 14) return "中午好"
  if (hour < 18) return "下午好"
  return "晚上好"
}

/* ---------------- AI 简报 ---------------- */

const MOOD: Record<Digest["mood"], { label: string; color: string; value: number }> = {
  calm: { label: "平静", color: "var(--status-good)", value: 0.28 },
  busy: { label: "繁忙", color: "var(--status-warning)", value: 0.64 },
  urgent: { label: "有急事", color: "var(--status-critical)", value: 0.95 },
}

const WINDOWS = [24, 48, 168]

function DigestCard({ stats }: { stats?: DashboardStats }) {
  const { data: digest, isLoading, mutate } = useDigest()
  const [busy, setBusy] = React.useState(false)
  const [hours, setHours] = React.useState(48)
  const greeting = useGreeting()

  async function generate(h = hours) {
    setBusy(true)
    try {
      await mutate(await api<Digest>("/api/digest", { method: "POST", json: { hours: h } }), { revalidate: false })
    } catch (e) {
      toast.error("简报生成失败", { description: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const mood = digest ? MOOD[digest.mood] : null

  return (
    <Tile ai className="col-span-full flex flex-col p-0 lg:col-span-2">
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full opacity-[0.13] blur-3xl ai-glow" />
      <div className="pointer-events-none absolute -bottom-28 left-10 size-56 rounded-full opacity-[0.08] blur-3xl ai-glow" />
      <div className="relative flex items-start gap-4 px-6 pt-6">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
            <IconSunrise className="size-4" stroke={1.75} />
            {greeting} · AI 收件箱简报
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-3/4" />
          ) : digest ? (
            <h2 className="text-[22px] leading-[1.35] font-semibold tracking-tight text-balance">{digest.headline}</h2>
          ) : (
            <h2 className="text-[22px] leading-[1.35] font-semibold tracking-tight text-muted-foreground">
              还没有简报。生成一份，快速了解最近该关注什么。
            </h2>
          )}
        </div>
        {mood && (
          <div className="flex shrink-0 flex-col items-center gap-1">
            <Ring value={mood.value} size={58} stroke={6} color={mood.color}>
              <span className="text-[11px] font-semibold" style={{ color: mood.color }}>
                {mood.label}
              </span>
            </Ring>
          </div>
        )}
      </div>

      <div className="relative grid flex-1 gap-4 px-6 pt-5 pb-5 md:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0">
          <p className="mb-2 text-[11.5px] font-medium tracking-wide text-muted-foreground">值得关注</p>
          {busy ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-xl shimmer bg-muted/60" />
              ))}
            </div>
          ) : digest?.highlights.length ? (
            <ul className="space-y-1.5">
              {digest.highlights.map((h, i) => (
                <motion.li key={h.messageId} {...fadeUp} transition={{ delay: 0.05 * i }}>
                  <Link
                    href={`/inbox?id=${h.messageId}`}
                    className="group flex items-center gap-3 rounded-xl bg-background/60 px-3 py-2 ring-1 ring-border/70 transition hover:bg-background hover:ring-border"
                  >
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold text-white"
                      style={{ background: categoryColor(h.category) }}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{h.title}</span>
                      <span className="block truncate text-[12px] text-muted-foreground">{h.reason}</span>
                    </span>
                    <IconArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                  </Link>
                </motion.li>
              ))}
            </ul>
          ) : (
            <div className="flex h-[132px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-[12.5px] text-muted-foreground">
              <IconCircleCheck className="size-6 opacity-60" stroke={1.5} />
              {digest ? "这段时间没有需要特别关注的邮件" : "简报会挑出重要邮件并合并待办"}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-[11.5px] font-medium tracking-wide text-muted-foreground">简报统计</p>
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="分析邮件" value={digest?.messageCount ?? "—"} />
            <MiniStat label="可忽略" value={digest?.skippable ?? "—"} hint="广告与无需处理的通知" />
            <MiniStat label="待办" value={digest?.todos.length ?? "—"} />
            <MiniStat label="AI 已分析" value={stats ? `${stats.totals.analyzed}/${stats.totals.total}` : "—"} />
          </div>
          {digest && digest.todos.length > 0 && (
            <ul className="mt-3 space-y-1">
              {digest.todos.slice(0, 3).map((t, i) => (
                <li key={i} className="flex items-start gap-2 text-[12.5px] leading-5">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ai" />
                  <span className="min-w-0 flex-1 line-clamp-1">{t.text}</span>
                  {t.due && <span className="shrink-0 text-[11px] text-muted-foreground">{t.due.slice(5)}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="relative flex items-center gap-2 border-t border-border/70 bg-background/40 px-6 py-3">
        <AISpark />
        <span className="flex-1 truncate text-[12px] text-muted-foreground">
          {digest ? `覆盖最近 ${digest.windowHours} 小时 · 生成于 ${ago(digest.generatedAt)}` : "基于每封邮件的 AI 分析结果汇总"}
        </span>
        <div className="flex rounded-lg bg-muted p-0.5">
          {WINDOWS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHours(h)}
              className={cn(
                "relative rounded-md px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors",
                hours === h && "text-foreground"
              )}
            >
              {hours === h && (
                <ActivePill layoutId="digest-window" dep={hours} className="absolute inset-0 rounded-md bg-background shadow-sm" />
              )}
              <span className="relative">{h === 168 ? "7 天" : `${h} 小时`}</span>
            </button>
          ))}
        </div>
        <Button size="sm" onClick={() => generate()} disabled={busy} variant="ai">
          <IconRefresh className={cn(busy && "animate-spin")} />
          {digest ? "重新生成" : "生成简报"}
        </Button>
      </div>
    </Tile>
  )
}

function MiniStat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl bg-background/60 px-3 py-2 ring-1 ring-border/70" title={hint}>
      <div className="text-[18px] leading-7 font-semibold tabular-nums">{value}</div>
      <div className="text-[11.5px] text-muted-foreground">{label}</div>
    </div>
  )
}

/* ---------------- KPI ---------------- */

function KpiColumn({ stats }: { stats?: DashboardStats }) {
  const t = stats?.totals
  const items = [
    {
      href: "/inbox?unread=1",
      icon: IconInbox,
      label: "未读",
      value: t?.unread,
      color: "var(--series-1)",
      ring: t && t.total ? t.unread / t.total : 0,
      sub: t ? `共 ${t.total} 封` : "",
    },
    {
      href: "/inbox",
      icon: IconBellRinging,
      label: "今日新邮件",
      value: t?.today,
      color: "var(--series-3)",
      sub: "按本地时间",
    },
    {
      href: "/inbox?important=1",
      icon: IconFlame,
      label: "重要未读",
      value: t?.important,
      color: "var(--status-critical)",
      sub: "重要度 ≥ 4",
    },
    {
      href: "/subscriptions",
      icon: IconSpeakerphone,
      label: "广告邮件",
      value: t?.ads,
      color: "var(--series-2)",
      sub: t ? `${t.unsubscribable} 个发件方可退订` : "",
    },
  ]
  return (
    <div className="col-span-full grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1">
      {items.map((it, i) => {
        const Icon = it.icon
        return (
          <Tile key={it.label} delay={0.04 * (i + 1)} className="flex p-0">
            <Link href={it.href} className="group flex flex-1 items-center gap-3.5 px-4 py-3.5">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                style={{ color: it.color, background: `color-mix(in oklab, ${it.color} 13%, transparent)` }}
              >
                <Icon className="size-5" stroke={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-muted-foreground">{it.label}</span>
                <span className="block text-[22px] leading-7 font-semibold tabular-nums">
                  {it.value ?? <Skeleton className="mt-1 h-6 w-10" />}
                </span>
              </span>
              <span className="hidden text-right text-[11px] text-muted-foreground sm:block">
                {it.ring !== undefined && t ? (
                  <Ring value={it.ring} size={36} stroke={4} color={it.color} />
                ) : (
                  it.sub
                )}
              </span>
              <IconArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
            </Link>
          </Tile>
        )
      })}
    </div>
  )
}

/* ---------------- 14 天趋势 ---------------- */

function VolumeChart({ stats }: { stats?: DashboardStats }) {
  const { data: accounts } = useAccounts()
  const { data, config } = React.useMemo(() => {
    const config: ChartConfig = {}
    for (const a of accounts ?? []) config[`a${a.id}`] = { label: a.name || a.email, color: `var(--series-${(a.color % 8) + 1})` }
    const data = (stats?.days ?? []).map((day) => {
      const row: Record<string, string | number> = { day: day.slice(5).replace("-", "/") }
      for (const a of accounts ?? []) row[`a${a.id}`] = 0
      for (const d of stats?.daily ?? []) if (d.day === day) row[`a${d.accountId}`] = d.n
      return row
    })
    return { data, config }
  }, [stats, accounts])
  const total = stats?.daily.reduce((s, d) => s + d.n, 0) ?? 0

  return (
    <Tile delay={0.12} className="col-span-full lg:col-span-2">
      <TileTitle
        icon={<IconCalendarDue />}
        extra={
          <div className="flex flex-wrap items-center gap-3">
            {accounts?.map((a) => (
              <span key={a.id} className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <span className="size-2 rounded-full" style={{ background: `var(--series-${(a.color % 8) + 1})` }} />
                {a.name || a.email}
              </span>
            ))}
          </div>
        }
      >
        近 14 天收信 <span className="ml-1 font-normal text-muted-foreground tabular-nums">{total} 封</span>
      </TileTitle>
      {stats ? (
        <ChartContainer config={config} className="aspect-auto h-[210px] w-full">
          <AreaChart data={data} margin={{ left: -18, right: 4, top: 6 }}>
            <defs>
              {accounts?.map((a) => (
                <linearGradient key={a.id} id={`fill-a${a.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={`var(--color-a${a.id})`} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={`var(--color-a${a.id})`} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 4" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={44} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
            {accounts?.map((a) => (
              <Area
                key={a.id}
                dataKey={`a${a.id}`}
                type="monotone"
                stackId="1"
                stroke={`var(--color-a${a.id})`}
                strokeWidth={2}
                fill={`url(#fill-a${a.id})`}
              />
            ))}
          </AreaChart>
        </ChartContainer>
      ) : (
        <Skeleton className="h-[210px] w-full rounded-xl" />
      )}
    </Tile>
  )
}

/* ---------------- 分类分布 ---------------- */

function CategoryDonut({ stats }: { stats?: DashboardStats }) {
  const [active, setActive] = React.useState<string | null>(null)
  const rows = React.useMemo(() => {
    const map = new Map(stats?.categories.map((c) => [c.category, c]))
    return CATEGORIES.map((c) => ({ ...c, total: map.get(c.id)?.total ?? 0, unread: map.get(c.id)?.unread ?? 0 })).filter((r) => r.total > 0)
  }, [stats])
  const total = rows.reduce((s, r) => s + r.total, 0)
  const focus = rows.find((r) => r.id === active)
  const config = Object.fromEntries(CATEGORIES.map((c) => [c.id, { label: c.label, color: categoryColor(c.id) }])) satisfies ChartConfig

  return (
    <Tile delay={0.16} className="col-span-full sm:col-span-1">
      <TileTitle icon={<AISpark />}>AI 分类</TileTitle>
      {stats ? (
        total ? (
          <div className="flex items-center gap-4">
            <div className="relative size-[132px] shrink-0">
              <ChartContainer config={config} className="aspect-square size-full">
                <PieChart>
                  <Pie
                    data={rows}
                    dataKey="total"
                    nameKey="id"
                    innerRadius={44}
                    outerRadius={64}
                    paddingAngle={2}
                    cornerRadius={4}
                    strokeWidth={0}
                    onMouseEnter={(_, i) => setActive(rows[i].id)}
                    onMouseLeave={() => setActive(null)}
                  >
                    {rows.map((r) => (
                      <Cell key={r.id} fill={categoryColor(r.id)} opacity={!active || active === r.id ? 1 : 0.3} />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[20px] leading-6 font-semibold tabular-nums">{focus?.total ?? total}</span>
                <span className="text-[11px] text-muted-foreground">{focus?.label ?? "全部"}</span>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-1">
              {rows
                .slice()
                .sort((a, b) => b.total - a.total)
                .map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/inbox?category=${r.id}`}
                      onMouseEnter={() => setActive(r.id)}
                      onMouseLeave={() => setActive(null)}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-1.5 py-0.5 text-[12.5px] transition-colors hover:bg-muted",
                        active === r.id && "bg-muted"
                      )}
                    >
                      <CategoryDot category={r.id} />
                      <span className="flex-1 truncate">{r.label}</span>
                      <span className="text-muted-foreground tabular-nums">{Math.round((r.total / total) * 100)}%</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ) : (
          <EmptyHint>邮件分析完成后显示分类分布</EmptyHint>
        )
      ) : (
        <Skeleton className="h-[132px] w-full rounded-xl" />
      )}
    </Tile>
  )
}

/* ---------------- 高频来源 ---------------- */

function TopSenders({ stats }: { stats?: DashboardStats }) {
  const max = Math.max(1, ...(stats?.topSenders.map((s) => s.n) ?? [1]))
  return (
    <Tile delay={0.2} className="col-span-full sm:col-span-1">
      <TileTitle icon={<IconArrowUpRight />}>30 天高频来源</TileTitle>
      {stats ? (
        stats.topSenders.length ? (
          <ul className="space-y-2.5">
            {stats.topSenders.map((s, i) => (
              <motion.li key={s.address} {...fadeUp} transition={{ delay: 0.03 * i }}>
                <Link href={`/inbox?sender=${encodeURIComponent(s.address)}`} className="group flex items-center gap-2.5">
                  <SenderAvatar name={s.name} address={s.address} domain={s.domain} size={26} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2 text-[12.5px]">
                      <span className="flex-1 truncate group-hover:underline">{s.name}</span>
                      <span className="text-muted-foreground tabular-nums">{s.n}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: categoryColor(s.category) }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(s.n / max) * 100}%` }}
                        transition={{ type: "spring", stiffness: 120, damping: 22, delay: 0.05 * i }}
                      />
                    </div>
                  </div>
                </Link>
              </motion.li>
            ))}
          </ul>
        ) : (
          <EmptyHint>暂无邮件</EmptyHint>
        )
      ) : (
        <Skeleton className="h-[180px] w-full rounded-xl" />
      )}
    </Tile>
  )
}

/* ---------------- 待办 ---------------- */

function Todos({ stats, onToggle }: { stats?: DashboardStats; onToggle: () => void }) {
  const [pending, setPending] = React.useState<string | null>(null)
  async function done(messageId: number, index: number) {
    const key = `${messageId}-${index}`
    setPending(key)
    try {
      await api(`/api/messages/${messageId}`, { method: "PATCH", json: { actionItemDone: { index, done: true } } })
      onToggle()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setPending(null)
    }
  }
  return (
    <Tile delay={0.24} className="col-span-full flex flex-col lg:col-span-2">
      <TileTitle icon={<IconCircleCheck />} extra={<span className="text-[11.5px] text-muted-foreground">AI 从邮件中提取</span>}>
        待办事项
      </TileTitle>
      {stats ? (
        stats.todos.length ? (
          // 同行卡片更高时网格会拉伸本卡片，列表区随之填满剩余高度；绝对定位避免列表反过来撑高整行
          <div className="relative -mx-2 min-h-[188px] flex-1">
            <ScrollArea className="absolute inset-0">
              <ul className="space-y-0.5 px-2 pr-3">
                {stats.todos.map((t) => {
                  const key = `${t.messageId}-${t.index}`
                  return (
                    <motion.li key={key} layout {...fadeUp} className="group flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-muted/60">
                      <button
                        type="button"
                        aria-label="标记完成"
                        onClick={() => done(t.messageId, t.index)}
                        disabled={pending === key}
                        className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ring-foreground/25 transition hover:bg-[var(--status-good)] hover:ring-[var(--status-good)]"
                      >
                        <IconCircleCheck className="size-4 text-white opacity-0 group-hover:opacity-100" stroke={2} />
                      </button>
                      <Link href={`/inbox?id=${t.messageId}`} className="min-w-0 flex-1">
                        <span className="block text-[12.5px] leading-5">{t.text}</span>
                        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <CategoryDot category={t.category} className="size-1.5" />
                          <span className="truncate">{t.source}</span>
                          {t.due && (
                            <span className="ml-auto shrink-0 rounded bg-muted px-1 tabular-nums">截止 {t.due.slice(5)}</span>
                          )}
                        </span>
                      </Link>
                    </motion.li>
                  )
                })}
              </ul>
            </ScrollArea>
          </div>
        ) : (
          <EmptyHint icon={<IconCircleCheck className="size-6 opacity-60" stroke={1.5} />}>没有未完成的待办</EmptyHint>
        )
      ) : (
        <Skeleton className="min-h-[188px] w-full flex-1 rounded-xl" />
      )}
    </Tile>
  )
}

/* ---------------- AI 队列 & 退订入口 ---------------- */

function QueueStrip({ stats }: { stats?: DashboardStats }) {
  const q = stats?.queue
  const t = stats?.totals
  const progress = t && t.total ? t.analyzed / t.total : 0
  return (
    <Tile delay={0.28} className="col-span-full flex flex-col p-0 sm:flex-row sm:items-stretch">
      <div className="flex flex-1 items-center gap-4 px-5 py-4">
        <Ring value={progress} size={48} stroke={5} color="var(--ai)">
          <AISpark className={cn("size-5", q?.running && "animate-pulse")} />
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">
            {q?.running ? <span className="text-ai">AI 正在分析新邮件</span> : "AI 分析"}
          </div>
          <div className="text-[12px] text-muted-foreground">
            {t ? `${t.analyzed} / ${t.total} 封已完成摘要、分类与来源识别` : "加载中"}
            {q?.running && q.total > 0 && ` · 本轮 ${q.processed}/${q.total}`}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-ai" animate={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </div>
      <div className="hidden w-px bg-border sm:block" />
      <Link href="/subscriptions" className="group flex flex-1 items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/40">
        <span
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl"
          style={{ color: "var(--series-2)", background: "color-mix(in oklab, var(--series-2) 12%, transparent)" }}
        >
          <IconMailOff className="size-6" stroke={1.6} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">一键退订</div>
          <div className="text-[12px] text-muted-foreground">
            {t ? `${t.unsubscribable} 个订阅/营销发件方可退订` : "加载中"}，标准请求 → 退订邮件 → AI 浏览器逐级尝试
          </div>
        </div>
        <IconArrowUpRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </Link>
    </Tile>
  )
}

function EmptyHint({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex h-[132px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-[12.5px] text-muted-foreground">
      {icon}
      {children}
    </div>
  )
}

export function DashboardView() {
  const { data: accounts, isLoading: accountsLoading } = useAccounts()
  const { data: stats, mutate } = useStats()

  if (!accountsLoading && accounts && accounts.length === 0) return <Onboarding />

  return (
    <>
      <PageHeader
        title="概览"
        description={accounts ? `${accounts.length} 个邮箱 · ${accounts.reduce((s, a) => s + a.total, 0)} 封邮件` : "加载中"}
        icon={<IconLayoutDashboard className="size-[18px]" stroke={1.75} />}
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
        <DigestCard stats={stats} />
        <KpiColumn stats={stats} />
        <VolumeChart stats={stats} />
        <CategoryDonut stats={stats} />
        <TopSenders stats={stats} />
        <Todos stats={stats} onToggle={() => void mutate()} />
        <QueueStrip stats={stats} />
        </div>
      </ScrollArea>
    </>
  )
}
