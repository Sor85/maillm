"use client"

import * as React from "react"
import { IconFlag, IconFlame, IconInbox, IconMail } from "@tabler/icons-react"
import { cn } from "cn"
import { CATEGORIES, categoryColor } from "@/lib/categories"
import type { MessageFilter, Serialized, AccountSummary } from "@/hooks/use-data"
import { ActivePill } from "@/components/ui/active-pill"

export type Counts = { category: string; total: number; unread: number }[] | null | undefined

function Row({
  active,
  onClick,
  children,
  layoutId = "inbox-filter",
  dep,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  layoutId?: string
  /** 同组当前选中值，变化时高亮块才滑动 */
  dep: unknown
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-foreground/75 transition-colors hover:text-foreground",
        active && "font-medium text-foreground"
      )}
    >
      {active && (
        <ActivePill
          layoutId={layoutId}
          dep={dep}
          className="absolute inset-0 rounded-lg bg-card shadow-[var(--panel-shadow)] ring-1 ring-border"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <span className="relative flex min-w-0 flex-1 items-center gap-2.5">{children}</span>
    </button>
  )
}

function Count({ n, strong }: { n?: number; strong?: boolean }) {
  if (!n) return null
  return (
    <span className={cn("ml-auto text-[11.5px] tabular-nums", strong ? "font-semibold text-foreground" : "text-muted-foreground")}>
      {n > 999 ? "999+" : n}
    </span>
  )
}

export function InboxFilters({
  filter,
  set,
  counts,
  accounts,
}: {
  filter: MessageFilter
  set: (patch: Partial<MessageFilter>, replace?: boolean) => void
  counts: Counts
  accounts?: Serialized<AccountSummary>[]
}) {
  const total = counts?.reduce((s, c) => s + c.total, 0) ?? 0
  const unread = counts?.reduce((s, c) => s + c.unread, 0) ?? 0
  const maxCat = Math.max(1, ...(counts?.map((c) => c.total) ?? [1]))
  const view = filter.unread ? "unread" : filter.important ? "important" : filter.flagged ? "flagged" : "all"
  const quick = [
    { id: "all", label: "全部邮件", icon: IconInbox, n: total },
    { id: "unread", label: "未读", icon: IconMail, n: unread, strong: true },
    { id: "important", label: "重要", icon: IconFlame },
    { id: "flagged", label: "已标记", icon: IconFlag },
  ] as const

  return (
    <div className="space-y-5 px-3 py-4">
      <div className="space-y-0.5">
        {quick.map((q) => {
          const Icon = q.icon
          return (
            <Row
              key={q.id}
              layoutId="inbox-quick"
              dep={view}
              active={view === q.id}
              onClick={() =>
                set({ unread: q.id === "unread" || undefined, important: q.id === "important" || undefined, flagged: q.id === "flagged" || undefined })
              }
            >
              <Icon className="size-4 shrink-0 text-muted-foreground" stroke={1.8} />
              {q.label}
              <Count n={"n" in q ? q.n : undefined} strong={"strong" in q && q.strong} />
            </Row>
          )
        })}
      </div>

      {!!accounts?.length && (
        <div>
          <p className="mb-1 px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground">邮箱</p>
          <div className="space-y-0.5">
            <Row layoutId="inbox-account" dep={filter.accountId} active={!filter.accountId} onClick={() => set({ accountId: undefined })}>
              <span className="flex size-4 items-center justify-center">
                <span className="grid grid-cols-2 gap-[2px]">
                  {[1, 2, 3, 4].map((i) => (
                    <span key={i} className="size-[5px] rounded-full" style={{ background: `var(--series-${i})` }} />
                  ))}
                </span>
              </span>
              所有邮箱
            </Row>
            {accounts.map((a) => (
              <Row key={a.id} layoutId="inbox-account" dep={filter.accountId} active={filter.accountId === a.id} onClick={() => set({ accountId: a.id })}>
                <span className="flex size-4 items-center justify-center">
                  <span className="size-2.5 rounded-full" style={{ background: `var(--series-${(a.color % 8) + 1})` }} />
                </span>
                <span className="min-w-0 flex-1 truncate" title={a.email}>
                  {a.name || a.email}
                </span>
                {a.lastError ? (
                  <span className="ml-auto size-1.5 rounded-full bg-destructive" title={a.lastError} />
                ) : (
                  <Count n={a.unread} strong />
                )}
              </Row>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-1 px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground">AI 分类</p>
        <div className="space-y-0.5">
          {CATEGORIES.map((c) => {
            const row = counts?.find((x) => x.category === c.id)
            return (
              <Row
                key={c.id}
                layoutId="inbox-category"
                dep={filter.category}
                active={filter.category === c.id}
                onClick={() => set({ category: filter.category === c.id ? undefined : c.id })}
              >
                <span className="flex size-4 items-center justify-center">
                  <span className="size-2.5 rounded-[3px]" style={{ background: categoryColor(c.id) }} />
                </span>
                <span className="w-9 shrink-0">{c.label}</span>
                <span className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
                    style={{ width: `${((row?.total ?? 0) / maxCat) * 100}%`, background: categoryColor(c.id), opacity: 0.7 }}
                  />
                </span>
                <span className="w-8 text-right text-[11.5px] text-muted-foreground tabular-nums">{row?.total ?? 0}</span>
              </Row>
            )
          })}
        </div>
      </div>
    </div>
  )
}
