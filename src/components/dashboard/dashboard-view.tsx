"use client"

import * as React from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts"
import {
  IconArrowUpRight,
  IconBellRinging,
  IconCalendarDue,
  IconFlame,
  IconInbox,
  IconLayoutDashboard,
  IconMailOff,
  IconSpeakerphone,
  IconTrendingUp,
} from "@tabler/icons-react"
import { cn } from "cn"
import { useAccounts, useCategories, useStats, type DashboardStats } from "@/hooks/use-data"
import { AISpark, CategoryDot, Ring, Sparkline } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { PageHeader } from "@/components/shell/page-header"
import { AnalysisDialog } from "./analysis-dialog"
import { BriefingCard } from "./briefing"
import { Tile, fadeUp } from "./tile"
import { Onboarding } from "./onboarding"

function TileTitle({ icon, children, extra }: { icon?: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {icon && <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>}
      <h2 className="flex-1 text-[13px] font-semibold tracking-tight">{children}</h2>
      {extra}
    </div>
  )
}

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
        <BriefingCard />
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
