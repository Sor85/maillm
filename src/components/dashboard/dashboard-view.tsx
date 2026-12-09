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
  IconTrendingUp,
} from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { useLocalHour } from "@/hooks/use-client"
import { useAccounts, useCategories, useDigest, useStats, type DashboardStats, type Digest } from "@/hooks/use-data"
import { AISpark, CategoryDot, Ring, Sparkline } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ActivePill } from "@/components/ui/active-pill"
import { PageHeader } from "@/components/shell/page-header"
import { AnalysisDialog } from "./analysis-dialog"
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

function DigestCard() {
  const categories = useCategories()
  const { data, isLoading, mutate } = useDigest()
  const digest = data?.digest
  const [manual, setManual] = React.useState(false)
  const busy = manual || !!data?.generating
  const [hours, setHours] = React.useState(48)
  const greeting = useGreeting()

  async function generate(h = hours) {
    setManual(true)
    try {
      const next = await api<Digest>("/api/digest", { method: "POST", json: { hours: h } })
      await mutate({ digest: next, generating: false }, { revalidate: false })
    } catch (e) {
      toast.error("简报生成失败", { description: (e as Error).message })
    } finally {
      setManual(false)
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
          {isLoading || (busy && !digest) ? (
            <Skeleton className="h-8 w-3/4" />
          ) : digest ? (
            <h2 className="text-[22px] leading-[1.35] font-semibold tracking-tight text-balance">{digest.headline}</h2>
          ) : (
            <h2 className="text-[22px] leading-[1.35] font-semibold tracking-tight text-muted-foreground">
              还没有简报。打开概览时自动生成，也可手动生成。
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
                      style={{ background: categories.color(h.category) }}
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
              {digest ? "这段时间没有需要特别关注的邮件" : "简报会挑出需要关注的重要邮件"}
            </div>
          )}
        </div>
        <DigestBreakdown digest={busy ? undefined : digest} />
      </div>

      <div className="relative flex items-center gap-2 border-t border-border/70 bg-background/40 px-6 py-3">
        <AISpark />
        <span className="flex-1 truncate text-[12px] text-muted-foreground">
          {busy ? "正在生成简报…" : digest ? `覆盖最近 ${digest.windowHours} 小时 · 生成于 ${ago(digest.generatedAt)}` : "基于每封邮件的 AI 分析结果汇总"}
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

/** 华夫格：10×5 共 50 格，每格代表 2%，按构成顺序着色；无数据时全部为底色。 */
function Waffle({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const cells: (string | null)[] = []
  if (total) {
    let acc = 0
    for (const p of parts) {
      const next = Math.round(((acc + p.value) / total) * 50)
      for (let i = Math.round((acc / total) * 50); i < next; i++) cells.push(p.color)
      acc += p.value
    }
  }
  while (cells.length < 50) cells.push(null)
  return (
    <div className="my-4 grid grid-cols-10 gap-1" aria-hidden>
      {cells.map((c, i) => (
        <motion.span
          key={i}
          className="aspect-square rounded-[4px]"
          style={{ background: c ?? "color-mix(in oklab, var(--foreground) 8%, transparent)" }}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: c === "var(--series-other)" ? 0.5 : 1, scale: 1 }}
          transition={{ delay: 0.008 * i, duration: 0.25 }}
        />
      ))}
    </div>
  )
}

/** 简报构成：分析的邮件按「重点 / 待浏览 / 可忽略」拆成一条堆叠条，下方图例给出具体数量。 */
function DigestBreakdown({ digest }: { digest?: Digest | null }) {
  const total = digest?.messageCount ?? 0
  const focus = digest?.highlights.length ?? 0
  const skip = Math.min(digest?.skippable ?? 0, Math.max(0, total - focus))
  const rest = Math.max(0, total - focus - skip)
  const parts = [
    { label: "重点", value: focus, color: "var(--status-critical)" },
    { label: "待浏览", value: rest, color: "var(--series-1)" },
    { label: "可忽略", value: skip, color: "var(--series-other)" },
  ]
  return (
    <div className="flex min-w-0 flex-col">
      <p className="mb-2 text-[11.5px] font-medium tracking-wide text-muted-foreground">简报构成</p>
      <div className="flex flex-1 flex-col rounded-xl bg-background/60 p-4 ring-1 ring-border/70">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[30px] leading-9 font-semibold tracking-tight tabular-nums">{digest ? total : "—"}</span>
          <span className="text-[12px] text-muted-foreground">封邮件已汇总</span>
        </div>
        <Waffle parts={parts} total={total} />
        <ul className="mt-auto space-y-2">
          {parts.map((p) => (
            <li key={p.label} className="flex items-center gap-2 text-[12.5px]">
              <span className="size-2 rounded-full" style={{ background: p.color }} />
              <span className="flex-1 text-muted-foreground">{p.label}</span>
              <span className="font-medium tabular-nums">{digest ? p.value : "—"}</span>
              <span className="w-9 text-right text-[11.5px] text-muted-foreground tabular-nums">{total ? `${Math.round((p.value / total) * 100)}%` : ""}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/* ---------------- KPI ---------------- */

/** 十格刻度条：按比例点亮，用于「占比」类指标。 */
function Segments({ value, color }: { value: number; color: string }) {
  const lit = value > 0 ? Math.max(1, Math.round(value * 10)) : 0
  return (
    <span className="flex h-7 items-end gap-[3px]" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <motion.span
          key={i}
          className="w-[5px] rounded-full"
          initial={{ height: 4 }}
          animate={{ height: i < lit ? 12 + i * 1.6 : 6 }}
          transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.02 * i }}
          style={{ background: i < lit ? color : "color-mix(in oklab, var(--foreground) 10%, transparent)" }}
        />
      ))}
    </span>
  )
}

function KpiColumn({ stats }: { stats?: DashboardStats }) {
  const t = stats?.totals
  // 近 7 天每日收信（合并所有邮箱）
  const week = React.useMemo(() => {
    const days = stats?.days.slice(-7) ?? []
    return days.map((day) => (stats?.daily ?? []).filter((d) => d.day === day).reduce((s, d) => s + d.n, 0))
  }, [stats])
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
  const items = [
    {
      href: "/inbox?unread=1",
      icon: IconInbox,
      label: "未读",
      value: t?.unread,
      color: "var(--series-1)",
      sub: t ? `共 ${t.total} 封` : "",
      visual: t ? (
        <Ring value={t.total ? t.unread / t.total : 0} size={46} stroke={5} color="var(--series-1)">
          <span className="text-[10.5px] font-semibold tabular-nums">{pct(t.unread, t.total)}%</span>
        </Ring>
      ) : null,
    },
    {
      href: "/inbox",
      icon: IconBellRinging,
      label: "今日新邮件",
      value: t?.today,
      color: "var(--series-3)",
      sub: `近 7 天 ${week.reduce((s, n) => s + n, 0)} 封`,
      visual: stats ? <Sparkline values={week} color="var(--series-3)" width={74} height={30} /> : null,
    },
    {
      href: "/inbox?important=1",
      icon: IconFlame,
      label: "重要未读",
      value: t?.important,
      color: "var(--status-critical)",
      sub: t ? `占未读 ${pct(t.important, t.unread)}% · 重要度 ≥ 4` : "",
      visual: t ? <Segments value={t.unread ? t.important / t.unread : 0} color="var(--status-critical)" /> : null,
    },
    {
      href: "/subscriptions",
      icon: IconSpeakerphone,
      label: "广告邮件",
      value: t?.ads,
      color: "var(--series-2)",
      sub: t ? `${t.unsubscribable} 个发件方可退订` : "",
      visual: t ? <Segments value={t.total ? t.ads / t.total : 0} color="var(--series-2)" /> : null,
    },
  ]
  return (
    <div className="col-span-full grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1">
      {items.map((it, i) => {
        const Icon = it.icon
        return (
          <Tile key={it.label} delay={0.04 * (i + 1)} className="flex p-0">
            <Link href={it.href} className="group flex flex-1 flex-col justify-between gap-3 px-4 py-3.5">
              <span className="flex items-center gap-2">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg"
                  style={{ color: it.color, background: `color-mix(in oklab, ${it.color} 13%, transparent)` }}
                >
                  <Icon className="size-4" stroke={1.9} />
                </span>
                <span className="flex-1 text-[12.5px] text-muted-foreground">{it.label}</span>
                <IconArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
              </span>
              <span className="flex items-end gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[26px] leading-8 font-semibold tracking-tight tabular-nums">
                    {it.value ?? <Skeleton className="mb-1 h-7 w-14" />}
                  </span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{it.sub}</span>
                </span>
                <span className="hidden shrink-0 sm:block">{it.visual}</span>
              </span>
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
  const categories = useCategories()
  const rows = React.useMemo(() => {
    const map = new Map(stats?.categories.map((c) => [c.category, c]))
    return categories.list.map((c) => ({ ...c, total: map.get(c.id)?.total ?? 0, unread: map.get(c.id)?.unread ?? 0 })).filter((r) => r.total > 0)
  }, [stats, categories.list])
  const total = rows.reduce((s, r) => s + r.total, 0)
  const focus = rows.find((r) => r.id === active)
  const config = Object.fromEntries(categories.list.map((c) => [c.id, { label: c.label, color: categories.color(c.id) }])) satisfies ChartConfig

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
                      <Cell key={r.id} fill={categories.color(r.id)} opacity={!active || active === r.id ? 1 : 0.3} />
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
  const categories = useCategories()
  const max = Math.max(1, ...(stats?.topSenders.map((s) => s.n) ?? [1]))
  return (
    <Tile delay={0.2} className="col-span-full sm:col-span-1 lg:col-span-full">
      <TileTitle icon={<IconTrendingUp />}>30 天高频来源</TileTitle>
      {stats ? (
        stats.topSenders.length ? (
          <ul className="grid gap-x-6 gap-y-2.5 lg:grid-cols-3">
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
                        style={{ background: categories.color(s.category) }}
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

/* ---------------- AI 队列 & 退订入口 ---------------- */

function QueueStrip({ stats, onChanged }: { stats?: DashboardStats; onChanged: () => void }) {
  const [open, setOpen] = React.useState(false)
  const q = stats?.queue
  const t = stats?.totals
  const progress = t && t.total ? t.analyzed / t.total : 0
  const left = t ? t.total - t.analyzed : 0
  return (
    <Tile delay={0.28} className="col-span-full flex flex-col p-0 sm:flex-row sm:items-stretch">
      <button type="button" onClick={() => setOpen(true)} className="group flex flex-1 items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/40">
        <Ring value={progress} size={48} stroke={5} color="var(--ai)">
          <AISpark className={cn("size-5", q?.running && "animate-pulse")} />
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">
            {q?.running ? <span className="text-ai">AI 正在分析新邮件</span> : "AI 分析"}
          </div>
          <div className="text-[12px] text-muted-foreground">
            {t ? `${t.analyzed} / ${t.total} 封已完成摘要、分类与来源识别` : "加载中"}
            {q?.running && q.total > 0 ? ` · 本轮 ${q.processed}/${q.total}` : left > 0 && ` · ${left} 封未完成`}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-ai" animate={{ width: `${progress * 100}%` }} />
          </div>
        </div>
        <IconArrowUpRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </button>
      <AnalysisDialog open={open} onOpenChange={setOpen} onChanged={onChanged} />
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
  const { data: stats, mutate: mutateStats } = useStats()

  if (!accountsLoading && accounts && accounts.length === 0) return <Onboarding />

  return (
    <>
      <PageHeader
        title="概览"
        description={accounts ? `${accounts.length} 个邮箱 · ${accounts.reduce((s, a) => s + a.total, 0)} 封邮件` : "加载中"}
        icon={<IconLayoutDashboard className="size-[18px]" stroke={1.75} />}
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-3 px-6 pb-6 sm:grid-cols-2 lg:grid-cols-3">
        <DigestCard />
        <KpiColumn stats={stats} />
        <VolumeChart stats={stats} />
        <CategoryDonut stats={stats} />
        <TopSenders stats={stats} />
        <QueueStrip stats={stats} onChanged={() => void mutateStats()} />
        </div>
      </ScrollArea>
    </>
  )
}
