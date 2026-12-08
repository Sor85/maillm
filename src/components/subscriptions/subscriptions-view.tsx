"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import {
  IconAlertTriangle,
  IconArrowUpRight,
  IconCheck,
  IconMailOff,
  IconNews,
  IconSearch,
  IconSelectAll,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { ago } from "@/lib/format"
import { useAccounts, useCategories, useSubscriptions, type AccountSummary, type Serialized, type Subscription } from "@/hooks/use-data"
import { CategoryBadge, Ring, Sparkline } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { PageHeader } from "@/components/shell/page-header"
import { JobStatusPill, METHOD_META, MethodPipeline } from "@/components/unsubscribe/job-timeline"
import { UnsubscribeSheet, startUnsubscribe, type UnsubscribeTarget } from "@/components/unsubscribe/unsubscribe-sheet"
import { SenderMailDialog } from "./sender-mail-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ActivePill } from "@/components/ui/active-pill"
import { NO_PASSWORD_MANAGER } from "@/lib/password-manager"

type View = "todo" | "done" | "all"
type Sort = "volume" | "recent" | "ads"

const isActive = (s: Subscription) => s.job?.status === "queued" || s.job?.status === "running"
const isDone = (s: Subscription) => s.job?.status === "success"
const canStart = (s: Subscription) => !!s.latestId && s.methods.length > 0 && !isActive(s) && !isDone(s)
/** 同一发件方在不同账户下各为一条订阅 */
const keyOf = (s: Subscription) => `${s.accountId}:${s.address}`
const accountColor = (a: Serialized<AccountSummary>) => `var(--series-${(a.color % 8) + 1})`

/* ---------------- 顶部概览 ---------------- */

function Overview({ subs }: { subs?: Subscription[] }) {
  const weeks = React.useMemo(() => {
    const w = Array.from({ length: 8 }, () => 0)
    for (const s of subs ?? []) s.weeks.forEach((n, i) => (w[i] += n))
    return w
  }, [subs])
  const total = subs?.length ?? 0
  const done = subs?.filter(isDone).length ?? 0
  const running = subs?.filter(isActive).length ?? 0
  const failed = subs?.filter((s) => s.job && (s.job.status === "failed" || s.job.status === "manual")).length ?? 0
  const pending = total - done - running - failed
  const stillSending = subs?.filter((s) => s.job?.stillSending).length ?? 0
  const perWeek = Math.round(weeks.slice(-4).reduce((a, b) => a + b, 0) / 4)
  const maxW = Math.max(1, ...weeks)

  const segments = [
    { label: "已退订", n: done, color: "var(--status-good)" },
    { label: "进行中", n: running, color: "var(--ai)" },
    { label: "需处理", n: failed, color: "var(--status-warning)" },
    { label: "未退订", n: pending, color: "color-mix(in oklab, var(--foreground) 14%, transparent)" },
  ]

  if (!subs) return <Skeleton className="mx-6 h-[136px] rounded-2xl" />

  return (
    <div className="mx-6 grid gap-3 md:grid-cols-[1.1fr_1.4fr_1fr]">
      <div className="panel flex items-center gap-4 p-5">
        <Ring value={total ? done / total : 0} size={76} stroke={8} color="var(--status-good)">
          <div className="text-center">
            <div className="text-[17px] leading-5 font-semibold tabular-nums">{total ? Math.round((done / total) * 100) : 0}%</div>
            <div className="text-[10px] text-muted-foreground">已清理</div>
          </div>
        </Ring>
        <div className="min-w-0 flex-1 space-y-1.5">
          {segments.map((s) => (
            <div key={s.label} className="flex items-center gap-2 text-[12px]">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              <span className="flex-1 text-muted-foreground">{s.label}</span>
              <span className="font-medium tabular-nums">{s.n}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="panel flex flex-col p-5">
        <div className="flex items-baseline gap-2">
          <span className="text-[24px] leading-8 font-semibold tabular-nums">{perWeek}</span>
          <span className="text-[12px] text-muted-foreground">封 / 周 · 来自 {total} 个订阅与营销发件方</span>
        </div>
        <div className="mt-auto flex h-14 items-end gap-1.5 pt-3">
          {weeks.map((n, i) => (
            <div key={i} className="group relative flex flex-1 flex-col items-center justify-end" style={{ height: "100%" }}>
              <motion.div
                className="w-full rounded-[5px]"
                style={{ background: i >= 4 ? "var(--series-2)" : "color-mix(in oklab, var(--series-2) 40%, transparent)" }}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(4, (n / maxW) * 100)}%` }}
                transition={{ type: "spring", stiffness: 140, damping: 20, delay: i * 0.03 }}
              />
              <span className="pointer-events-none absolute -top-5 rounded bg-popover px-1 text-[10.5px] tabular-nums opacity-0 shadow ring-1 ring-border transition group-hover:opacity-100">
                {n}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10.5px] text-muted-foreground">
          <span>8 周前</span>
          <span>本周</span>
        </div>
      </div>

      <div className="panel flex flex-col justify-center gap-3 p-5">
        {(["one-click", "mailto", "browser"] as const).map((m) => {
          const meta = METHOD_META[m]
          const Icon = meta.icon
          const n = subs.filter((s) => s.methods.includes(m)).length
          return (
            <div key={m} className="flex items-center gap-2.5 text-[12px]" title={meta.hint}>
              <span className="flex size-6 items-center justify-center rounded-lg bg-muted">
                <Icon className="size-3.5" />
              </span>
              <span className="w-[84px] shrink-0">{meta.label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <motion.span
                  className="block h-full rounded-full bg-foreground/60"
                  initial={{ width: 0 }}
                  animate={{ width: `${total ? (n / total) * 100 : 0}%` }}
                />
              </span>
              <span className="w-6 text-right text-muted-foreground tabular-nums">{n}</span>
            </div>
          )
        })}
        {stillSending > 0 && (
          <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--status-warning)]">
            <IconAlertTriangle className="size-3.5" />
            {stillSending} 个发件方退订后仍在发信
          </p>
        )}
      </div>
    </div>
  )
}

/* ---------------- 卡片 ---------------- */

function SubscriptionCard({
  s,
  account,
  selecting,
  selected,
  onSelect,
  onStart,
  onOpen,
  onView,
  starting,
}: {
  s: Subscription
  /** 查看所有邮箱时标出订阅所属的收件账户 */
  account?: Serialized<AccountSummary>
  selecting: boolean
  selected: boolean
  onSelect: (v: boolean) => void
  onStart: () => void
  onOpen: () => void
  /** 在模态窗口中查看该发件方的邮件 */
  onView: () => void
  starting: boolean
}) {
  const done = isDone(s)
  const active = isActive(s)
  const color = useCategories().color(s.category)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: done ? 0.72 : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={cn("panel group relative flex flex-col gap-3 p-4 transition-shadow", selected && "ring-2 ring-primary")}
    >
      <div className="flex items-start gap-3">
        <div className="relative">
          <SenderAvatar name={s.name} address={s.address} domain={s.domain} size={40} />
          {done && (
            <span className="absolute -right-1 -bottom-1 flex size-[18px] items-center justify-center rounded-full bg-[var(--status-good)] ring-2 ring-card">
              <IconCheck className="size-3 text-white" stroke={3} />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-[13.5px] font-semibold", done && "line-through decoration-foreground/30")}>{s.name}</div>
          <div className="truncate text-[11.5px] text-muted-foreground">{s.address}</div>
          {account && (
            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground" title={account.email}>
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: accountColor(account) }} />
              <span className="truncate">收件 {account.name || account.email}</span>
            </div>
          )}
        </div>
        {selecting && canStart(s) ? (
          <Checkbox checked={selected} onCheckedChange={(v) => onSelect(!!v)} aria-label="选择" className="mt-1" />
        ) : (
          <button
            type="button"
            onClick={onView}
            className="rounded-md p-1 text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100"
            aria-label="查看邮件"
          >
            <IconArrowUpRight className="size-4" />
          </button>
        )}
      </div>

      <div className="flex items-end gap-3">
        <div className="flex-1">
          <div className="flex items-baseline gap-1">
            <span className="text-[20px] leading-6 font-semibold tabular-nums">{s.total}</span>
            <span className="text-[11.5px] text-muted-foreground">封</span>
            {s.unread > 0 && <span className="ml-1 text-[11.5px] text-muted-foreground">· {s.unread} 未读</span>}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">最近 {ago(s.lastDate)}</div>
        </div>
        <Sparkline values={s.weeks} color={color} width={92} height={30} />
      </div>

      <div className="flex items-center gap-2">
        <CategoryBadge category={s.category} />
        {s.adRatio > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground" title="AI 判定为广告的比例">
            <span className="h-1 w-10 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-[var(--series-2)]" style={{ width: `${s.adRatio * 100}%` }} />
            </span>
            广告 {Math.round(s.adRatio * 100)}%
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center gap-2 border-t border-border/70 pt-3">
        {s.methods.length ? (
          <MethodPipeline methods={s.methods} size="sm" job={s.job ? { status: s.job.status, method: s.job.method, steps: [] } : null} />
        ) : (
          <span className="text-[11.5px] text-muted-foreground">未提供退订方式</span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {s.job?.stillSending && (
            <span title="退订后仍收到新邮件" className="text-[var(--status-warning)]">
              <IconAlertTriangle className="size-4" />
            </span>
          )}
          {s.job && (active || !done) ? (
            <button type="button" onClick={onOpen}>
              <JobStatusPill status={s.job.status} />
            </button>
          ) : null}
          {done ? (
            <Button size="xs" variant="ghost" onClick={onOpen}>
              记录
            </Button>
          ) : canStart(s) && !selecting ? (
            <Button size="xs" onClick={onStart} disabled={starting}>
              <IconMailOff />
              {s.job ? "重试" : "退订"}
            </Button>
          ) : null}
        </div>
      </div>
    </motion.div>
  )
}

/* ---------------- 账户切换 ---------------- */

function AccountTabs({
  accounts,
  subs,
  value,
  onChange,
}: {
  accounts: Serialized<AccountSummary>[]
  subs?: Subscription[]
  value: number | null
  onChange: (id: number | null) => void
}) {
  const todo = (id: number | null) => subs?.filter((s) => (id === null || s.accountId === id) && !isDone(s)).length ?? 0
  const items = [{ id: null, label: "所有邮箱", title: undefined, color: null }, ...accounts.map((a) => ({ id: a.id, label: a.name || a.email, title: a.email, color: accountColor(a) }))]
  return (
    // 首行位于滚动区顶端，留出上边距避免选中项的阴影被裁切
    <div className="mx-6 mb-3 flex flex-wrap items-center gap-1.5 pt-1">
      {items.map((it) => {
        const active = value === it.id
        return (
          <button
            key={it.id ?? "all"}
            type="button"
            title={it.title}
            onClick={() => onChange(it.id)}
            className={cn(
              "relative flex h-8 max-w-[220px] items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground",
              active && "text-foreground"
            )}
          >
            {active && <ActivePill layoutId="subs-account" dep={value} className="absolute inset-0 rounded-lg bg-card shadow-sm ring-1 ring-border ring-inset" />}
            {it.color ? (
              <span className="relative size-2.5 shrink-0 rounded-full" style={{ background: it.color }} />
            ) : (
              <span className="relative grid shrink-0 grid-cols-2 gap-[2px]">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className="size-[5px] rounded-full" style={{ background: `var(--series-${i})` }} />
                ))}
              </span>
            )}
            <span className="relative min-w-0 truncate">{it.label}</span>
            <span className="relative text-[11px] font-normal text-muted-foreground tabular-nums">{todo(it.id)}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- 页面 ---------------- */

export function SubscriptionsView() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const { data: accounts } = useAccounts()
  const { data: all, mutate } = useSubscriptions()
  // 当前账户记在地址参数 account 中，侧栏账户头像在本页点击时切换到对应账户
  const rawAccount = Number(sp.get("account")) || null
  const accountId = rawAccount && accounts && !accounts.some((a) => a.id === rawAccount) ? null : rawAccount
  const subs = React.useMemo(() => (accountId ? all?.filter((s) => s.accountId === accountId) : all), [all, accountId])
  const accountById = React.useMemo(() => new Map(accounts?.map((a) => [a.id, a])), [accounts])
  const multi = (accounts?.length ?? 0) > 1
  const [view, setView] = React.useState<View>("todo")
  const [sort, setSort] = React.useState<Sort>("volume")
  const [q, setQ] = React.useState("")
  const [selecting, setSelecting] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [starting, setStarting] = React.useState<Set<string>>(new Set())
  const [sheet, setSheet] = React.useState<UnsubscribeTarget | null>(null)
  const [viewing, setViewing] = React.useState<Subscription | null>(null)

  const list = React.useMemo(() => {
    let l = subs ?? []
    if (view === "todo") l = l.filter((s) => !isDone(s))
    if (view === "done") l = l.filter(isDone)
    if (q) {
      const k = q.toLowerCase()
      l = l.filter((s) => s.name.toLowerCase().includes(k) || s.address.toLowerCase().includes(k))
    }
    const by: Record<Sort, (a: Subscription, b: Subscription) => number> = {
      volume: (a, b) => b.total - a.total,
      recent: (a, b) => b.lastDate - a.lastDate,
      ads: (a, b) => b.adRatio - a.adRatio || b.total - a.total,
    }
    return [...l].sort(by[sort])
  }, [subs, view, sort, q])

  const counts = { todo: subs?.filter((s) => !isDone(s)).length ?? 0, done: subs?.filter(isDone).length ?? 0, all: subs?.length ?? 0 }

  function setAccount(id: number | null) {
    const p = new URLSearchParams(sp.toString())
    if (id) p.set("account", String(id))
    else p.delete("account")
    const qs = p.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    setSelected(new Set())
  }

  function targetOf(s: Subscription, jobId: number | null): UnsubscribeTarget {
    return { jobId, messageId: s.latestId, name: s.name, address: s.address, domain: s.domain, methods: s.methods }
  }

  async function start(s: Subscription, open = true) {
    if (!s.latestId) return
    setStarting((p) => new Set(p).add(keyOf(s)))
    try {
      const id = await startUnsubscribe(s.latestId)
      if (open) setSheet(targetOf(s, id))
      void mutate()
    } catch (e) {
      toast.error(`${s.name} 退订失败`, { description: (e as Error).message })
    } finally {
      setStarting((p) => {
        const n = new Set(p)
        n.delete(keyOf(s))
        return n
      })
    }
  }

  async function startSelected() {
    const targets = (subs ?? []).filter((s) => selected.has(keyOf(s)) && canStart(s))
    setSelecting(false)
    setSelected(new Set())
    toast.message(`已提交 ${targets.length} 个退订任务`, { description: "标准请求与退订邮件立即执行，需要浏览器的任务会排队处理" })
    await Promise.all(targets.map((s) => start(s, false)))
  }

  const selectable = list.filter(canStart)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="订阅管理"
        description="按收件账户与发件方聚合的订阅与营销邮件，逐级尝试标准一键退订、退订邮件与 AI 后台浏览器"
        icon={<IconNews className="size-[18px]" stroke={1.75} />}
        actions={
          selecting ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(selectable.map(keyOf)))}>
                <IconSelectAll />
                全选 {selectable.length}
              </Button>
              <Button variant="outline" size="sm" onClick={() => (setSelecting(false), setSelected(new Set()))}>
                取消
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setSelecting(true)} disabled={!subs?.some(canStart)}>
              <IconSelectAll />
              批量退订
            </Button>
          )
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto max-w-[1240px] pb-24">
          {multi && <AccountTabs accounts={accounts!} subs={all} value={accountId} onChange={setAccount} />}
          <Overview subs={subs} />

          <div className="sticky top-0 z-10 mt-4 flex flex-wrap items-center gap-2 bg-background px-6 py-3">
            <div className="flex rounded-lg bg-muted p-0.5">
              {(
                [
                  ["todo", "待处理"],
                  ["done", "已退订"],
                  ["all", "全部"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={cn("relative rounded-md px-3 py-1 text-[12.5px] font-medium text-muted-foreground transition-colors", view === id && "text-foreground")}
                >
                  {view === id && <ActivePill layoutId="subs-view" dep={view} className="absolute inset-0 rounded-md bg-background shadow-sm" />}
                  <span className="relative">
                    {label}
                    <span className="ml-1 text-[11px] text-muted-foreground tabular-nums">{counts[id]}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
              {(
                [
                  ["volume", "按数量"],
                  ["recent", "按最近"],
                  ["ads", "按广告占比"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSort(id)}
                  className={cn("rounded-md px-2 py-1 transition-colors hover:text-foreground", sort === id && "bg-muted font-medium text-foreground")}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex h-8 w-56 items-center rounded-lg bg-muted/70 ring-1 ring-transparent focus-within:bg-background focus-within:ring-ring/40">
              <IconSearch className="ml-2.5 size-4 text-muted-foreground" />
              <input
                {...NO_PASSWORD_MANAGER}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜索发件方"
                className="h-full min-w-0 flex-1 bg-transparent px-2 text-[13px] outline-none placeholder:text-muted-foreground/80"
              />
              {q && (
                <button type="button" onClick={() => setQ("")} className="mr-1.5 p-0.5 text-muted-foreground" aria-label="清除">
                  <IconX className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="px-6">
            {!subs ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-[214px] rounded-2xl" />
                ))}
              </div>
            ) : list.length ? (
              <motion.div layout className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence mode="popLayout" initial={false}>
                  {list.map((s) => (
                    <SubscriptionCard
                      key={keyOf(s)}
                      s={s}
                      account={multi && !accountId ? accountById.get(s.accountId) : undefined}
                      selecting={selecting}
                      selected={selected.has(keyOf(s))}
                      onSelect={(v) =>
                        setSelected((p) => {
                          const n = new Set(p)
                          if (v) n.add(keyOf(s))
                          else n.delete(keyOf(s))
                          return n
                        })
                      }
                      starting={starting.has(keyOf(s))}
                      onStart={() => start(s)}
                      onOpen={() => s.job && setSheet(targetOf(s, s.job.id))}
                      onView={() => setViewing(s)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-16 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-[color-mix(in_oklab,var(--status-good)_13%,transparent)] text-[var(--status-good)]">
                  <IconCheck className="size-6" stroke={2} />
                </span>
                <p className="text-[13.5px] font-medium">{view === "todo" ? "没有待处理的订阅" : view === "done" ? "还没有退订记录" : "没有发现订阅邮件"}</p>
                <p className="text-[12.5px] text-muted-foreground">带有 List-Unsubscribe 头或被 AI 识别为广告的邮件会出现在这里</p>
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      <AnimatePresence>
        {selecting && selected.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center"
          >
            <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-foreground py-2 pr-2 pl-4 text-background shadow-2xl">
              <span className="text-[13px]">
                已选 <span className="font-semibold tabular-nums">{selected.size}</span> 个订阅
              </span>
              <Button size="sm" variant="secondary" onClick={startSelected}>
                <IconMailOff />
                全部退订
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SenderMailDialog sub={viewing} onOpenChange={(o) => !o && setViewing(null)} onChanged={() => void mutate()} />

      <UnsubscribeSheet
        target={sheet}
        onOpenChange={(o) => {
          if (!o) {
            setSheet(null)
            void mutate()
          }
        }}
        onJobChange={(jobId) => setSheet((s) => (s ? { ...s, jobId } : s))}
      />
    </div>
  )
}
