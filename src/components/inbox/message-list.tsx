"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { isThisWeek, isToday, isYesterday } from "date-fns"
import { IconFlagFilled, IconPaperclip, IconSpeakerphone } from "@tabler/icons-react"
import { cn } from "cn"
import { CATEGORY_MAP, categoryColor } from "@/lib/categories"
import type { MailCategory } from "@/lib/db/schema"
import { shortTime } from "@/lib/format"
import type { AccountSummary, ListItem, Serialized } from "@/hooks/use-data"
import { AISpark, ImportanceMeter } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function groupOf(date: string) {
  const d = new Date(date)
  if (isToday(d)) return "今天"
  if (isYesterday(d)) return "昨天"
  if (isThisWeek(d, { weekStartsOn: 1 })) return "本周"
  return d.getFullYear() === new Date().getFullYear() ? `${d.getMonth() + 1} 月` : `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`
}

function MessageRow({
  m,
  selected,
  accountColor,
  onSelect,
}: {
  m: ListItem
  selected: boolean
  accountColor?: number
  onSelect: () => void
}) {
  const name = m.sourceName || m.fromName || m.fromAddress
  const analyzing = m.aiStatus === "pending" || m.aiStatus === "running"
  const cat = m.category ? CATEGORY_MAP[m.category as MailCategory] : null
  return (
    <button
      type="button"
      data-id={m.id}
      onClick={onSelect}
      className={cn(
        "group relative flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
        selected ? "bg-accent" : "hover:bg-muted/70"
      )}
    >
      {selected && (
        <motion.span
          layoutId="inbox-selected"
          className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-full bg-primary"
          transition={{ type: "spring", stiffness: 600, damping: 42 }}
        />
      )}
      <div className="relative mt-0.5">
        <SenderAvatar name={name} address={m.fromAddress} domain={m.sourceDomain} size={34} />
        {accountColor !== undefined && (
          <span
            className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background"
            style={{ background: `var(--series-${(accountColor % 8) + 1})` }}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {!m.seen && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="未读" />}
          <span className={cn("min-w-0 flex-1 truncate text-[13px]", m.seen ? "text-foreground/80" : "font-semibold")}>{name}</span>
          {m.flagged && <IconFlagFilled className="size-3 shrink-0 text-[var(--series-2)]" />}
          {m.hasAttachments && <IconPaperclip className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{shortTime(m.date)}</span>
        </div>
        <div className={cn("mt-0.5 truncate text-[12.5px]", m.seen ? "text-foreground/70" : "font-medium text-foreground")}>
          {m.subject || "（无主题）"}
        </div>
        <div className="mt-0.5 flex items-start gap-1.5 text-[12px] leading-[18px] text-muted-foreground">
          {analyzing ? (
            <span className="mt-1 h-2.5 w-4/5 rounded-full bg-muted shimmer" />
          ) : m.summary ? (
            <>
              <AISpark className="mt-[2px] size-3 shrink-0" />
              <span className="line-clamp-2">{m.summary}</span>
            </>
          ) : (
            <span className="line-clamp-2">{m.snippet}</span>
          )}
        </div>
        {(cat || m.importance || m.isAd) && (
          <div className="mt-1.5 flex items-center gap-2">
            {cat && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full" style={{ background: categoryColor(cat.id) }} />
                {cat.label}
              </span>
            )}
            {m.isAd && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--series-2)]">
                <IconSpeakerphone className="size-3" />
                广告
              </span>
            )}
            <ImportanceMeter value={m.importance} className="ml-auto" />
          </div>
        )}
      </div>
    </button>
  )
}

export function MessageList({
  items,
  selectedId,
  onSelect,
  loading,
  loadingMore,
  hasMore,
  onLoadMore,
  accounts,
  showAccount,
  empty,
}: {
  items: ListItem[]
  selectedId: number | null
  onSelect: (id: number) => void
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  onLoadMore: () => void
  accounts?: Serialized<AccountSummary>[]
  showAccount: boolean
  empty: React.ReactNode
}) {
  const viewport = React.useRef<HTMLDivElement>(null)
  const sentinel = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver((e) => e[0].isIntersecting && onLoadMore(), {
      root: viewport.current,
      rootMargin: "400px",
    })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, onLoadMore, items.length])

  // 键盘切换时保证选中项可见
  React.useEffect(() => {
    if (!selectedId) return
    viewport.current?.querySelector(`[data-id="${selectedId}"]`)?.scrollIntoView({ block: "nearest" })
  }, [selectedId])

  const colorOf = React.useMemo(() => new Map(accounts?.map((a) => [a.id, a.color])), [accounts])

  const groups = React.useMemo(() => {
    const out: { label: string; items: ListItem[] }[] = []
    for (const m of items) {
      const label = groupOf(m.date)
      const last = out.at(-1)
      if (last?.label === label) last.items.push(m)
      else out.push({ label, items: [m] })
    }
    return out
  }, [items])

  return (
    <ScrollArea className="min-h-0 flex-1" viewportRef={viewport}>
      <div className="px-2 pr-3 pb-3">
        {loading && !items.length ? (
          <div className="space-y-1 pt-1">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex gap-3 px-3 py-2.5">
                <Skeleton className="size-[34px] rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : !items.length ? (
          empty
        ) : (
          <>
            {groups.map((g) => (
              <section key={g.label}>
                <h3 className="sticky top-0 z-10 bg-background/85 px-3 pt-3 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground backdrop-blur">
                  {g.label}
                </h3>
                <AnimatePresence initial={false}>
                  {g.items.map((m) => (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                    >
                      <MessageRow
                        m={m}
                        selected={m.id === selectedId}
                        onSelect={() => onSelect(m.id)}
                        accountColor={showAccount ? colorOf.get(m.accountId) : undefined}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </section>
            ))}
            <div ref={sentinel} className="flex h-12 items-center justify-center text-[12px] text-muted-foreground">
              {loadingMore ? <Spinner className="size-4" /> : hasMore ? null : `共 ${items.length} 封`}
            </div>
          </>
        )}
      </div>
    </ScrollArea>
  )
}
