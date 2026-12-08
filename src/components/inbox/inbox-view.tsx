"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { mutate as globalMutate } from "swr"
import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconChecks,
  IconInbox,
  IconSearch,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { useAccounts, useMessages, type MessageFilter } from "@/hooks/use-data"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { GlassFrame } from "@/components/shell/glass-frame"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { NO_PASSWORD_MANAGER } from "@/lib/password-manager"
import { InboxFilters } from "./inbox-filters"
import { MessageDetailPane } from "./message-detail"
import { MessageList } from "./message-list"

function parseFilter(sp: URLSearchParams): MessageFilter {
  const cat = sp.get("category")
  const acc = Number(sp.get("account"))
  return {
    accountId: Number.isInteger(acc) && acc > 0 ? acc : undefined,
    category: cat || undefined,
    unread: sp.get("unread") === "1" || undefined,
    flagged: sp.get("flagged") === "1" || undefined,
    important: sp.get("important") === "1" || undefined,
    q: sp.get("q") || undefined,
    sender: sp.get("sender") || undefined,
  }
}

const KEYS: Record<keyof MessageFilter, string> = {
  accountId: "account",
  category: "category",
  unread: "unread",
  flagged: "flagged",
  important: "important",
  q: "q",
  sender: "sender",
}

function EmptyDetail() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center">
      <svg width="148" height="112" viewBox="0 0 148 112" aria-hidden>
        <rect x="14" y="26" width="104" height="72" rx="14" fill="var(--muted)" stroke="var(--border)" />
        <path d="M22 36 66 66l44-30" fill="none" stroke="var(--border)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="30" y="14" width="104" height="72" rx="14" fill="var(--card)" stroke="var(--border)" />
        <path d="M38 24 82 54l44-30" fill="none" stroke="color-mix(in oklab, var(--foreground) 22%, transparent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="128" cy="18" r="14" fill="var(--ai)" />
        <path
          fill="white"
          transform="translate(120 10) scale(0.67)"
          d="M12 2.5c.4 0 .7.3.8.6l1.2 3.9a4 4 0 0 0 2.6 2.6l3.9 1.2a.8.8 0 0 1 0 1.6l-3.9 1.2a4 4 0 0 0-2.6 2.6l-1.2 3.9a.8.8 0 0 1-1.6 0l-1.2-3.9a4 4 0 0 0-2.6-2.6l-3.9-1.2a.8.8 0 0 1 0-1.6l3.9-1.2A4 4 0 0 0 10 7l1.2-3.9c.1-.3.4-.6.8-.6Z"
        />
      </svg>
      <div>
        <p className="text-[14px] font-medium">选择一封邮件</p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">AI 摘要、来源识别与退订入口会显示在这里</p>
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-[12px] text-muted-foreground">
        {[
          [["J", "K"], "上下切换"],
          [["R"], "AI 回复"],
          [["U"], "已读 / 未读"],
          [["S"], "标记"],
          [["/"], "搜索"],
          [["Esc"], "关闭"],
        ].map(([keys, label]) => (
          <span key={label as string} className="flex items-center gap-1.5">
            {(keys as string[]).map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
            <span className="ml-0.5">{label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function InboxView() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const filter = React.useMemo(() => parseFilter(new URLSearchParams(sp.toString())), [sp])
  const selectedId = Number(sp.get("id")) || null
  const [query, setQuery] = React.useState(filter.q ?? "")
  const [replyOpen, setReplyOpen] = React.useState(false)
  const searchRef = React.useRef<HTMLInputElement>(null)

  const { data: accounts } = useAccounts()
  const { data: pages, size, setSize, isLoading, isValidating, mutate } = useMessages(filter)
  const items = React.useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages])
  const counts = pages?.[0]?.counts
  const hasMore = !!pages?.at(-1)?.nextCursor
  const loadingMore = isValidating && size > (pages?.length ?? 0)

  const navigate = React.useCallback(
    (mutateParams: (p: URLSearchParams) => void) => {
      const p = new URLSearchParams(sp.toString())
      mutateParams(p)
      const qs = p.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [sp, router, pathname]
  )

  const setFilter = React.useCallback(
    (patch: Partial<MessageFilter>) =>
      navigate((p) => {
        for (const [k, v] of Object.entries(patch) as [keyof MessageFilter, unknown][]) {
          const key = KEYS[k]
          if (v === undefined || v === false || v === "") p.delete(key)
          else p.set(key, v === true ? "1" : String(v))
        }
      }),
    [navigate]
  )

  const select = React.useCallback(
    (id: number | null) => {
      setReplyOpen(false)
      navigate((p) => (id ? p.set("id", String(id)) : p.delete("id")))
    },
    [navigate]
  )

  // 搜索输入防抖后写入 URL
  React.useEffect(() => {
    if ((filter.q ?? "") === query) return
    const t = setTimeout(() => setFilter({ q: query || undefined }), 280)
    return () => clearTimeout(t)
  }, [query]) // eslint-disable-line react-hooks/exhaustive-deps

  // 打开即标记已读（每封只触发一次）
  const marked = React.useRef(new Set<number>())
  React.useEffect(() => {
    if (!selectedId || marked.current.has(selectedId)) return
    const item = items.find((m) => m.id === selectedId)
    if (!item || item.seen) return
    marked.current.add(selectedId)
    void mutate(
      (pgs) => pgs?.map((pg) => ({ ...pg, items: pg.items.map((m) => (m.id === selectedId ? { ...m, seen: true } : m)) })),
      { revalidate: false }
    )
    void api(`/api/messages/${selectedId}`, { method: "PATCH", json: { seen: true } }).then(() => {
      void globalMutate("/api/accounts")
      void globalMutate(`/api/messages/${selectedId}`)
    })
  }, [selectedId, items, mutate])

  // 列表级快捷键：J/K 切换、/ 搜索、Esc 关闭
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (t.closest("input, textarea, [contenteditable=true], [role=dialog]")) {
        if (e.key === "Escape" && t === searchRef.current) searchRef.current?.blur()
        return
      }
      const idx = items.findIndex((m) => m.id === selectedId)
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault()
        const next = items[Math.min(items.length - 1, idx + 1)]
        if (next) select(next.id)
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault()
        const prev = items[Math.max(0, idx - 1)]
        if (prev) select(prev.id)
      } else if (e.key === "/") {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === "Escape" && !replyOpen) {
        select(null)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [items, selectedId, select, replyOpen])

  async function markAllRead() {
    const ids = items.filter((m) => !m.seen).map((m) => m.id)
    if (!ids.length) return
    try {
      await api("/api/messages", { method: "PATCH", json: { ids: ids.slice(0, 500), seen: true } })
      toast.success(`已将 ${Math.min(ids.length, 500)} 封标为已读`)
      void mutate()
      void globalMutate("/api/accounts")
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const refresh = React.useCallback(() => {
    void mutate()
    void globalMutate("/api/accounts")
  }, [mutate])

  const account = accounts?.find((a) => a.id === filter.accountId)
  const unreadInView = items.filter((m) => !m.seen).length
  const filters = <InboxFilters filter={filter} set={setFilter} counts={counts} accounts={accounts} />
  const activeChips = [
    filter.sender && { key: "sender" as const, label: `发件人：${filter.sender}` },
  ].filter(Boolean) as { key: keyof MessageFilter; label: string }[]

  return (
    <div className="flex min-h-0 flex-1">
      {/* 筛选栏 */}
      <aside className="hidden w-[228px] shrink-0 flex-col border-r bg-muted/30 xl:flex">
        <GlassFrame
          barClassName="[--bar-bg:color-mix(in_oklab,var(--muted)_30%,var(--background))]"
          bar={
            <div className="flex h-[56px] items-center gap-2.5 px-5">
              <IconInbox className="size-[18px] text-muted-foreground" stroke={1.75} />
              <h1 className="text-[15px] font-semibold tracking-tight">收件箱</h1>
            </div>
          }
        >
          <ScrollArea className="min-h-0 flex-1" underBar>
            {filters}
          </ScrollArea>
        </GlassFrame>
      </aside>

      {/* 列表 */}
      <section className={cn("flex min-w-0 shrink-0 flex-col border-r lg:w-[380px]", selectedId ? "hidden lg:flex" : "flex w-full")}>
        <GlassFrame
          bar={
            <>
              <div className="flex h-[56px] items-center gap-2 px-3">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon-sm" className="xl:hidden" aria-label="筛选">
                      <IconAdjustmentsHorizontal />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[248px] p-0">
                    <ScrollArea className="max-h-[70vh]" viewportClassName="max-h-[70vh]">
                      {filters}
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
                <div className="relative flex h-8 min-w-0 flex-1 items-center rounded-lg bg-muted/70 ring-1 ring-transparent transition focus-within:bg-background focus-within:ring-ring/40">
                  <IconSearch className="ml-2.5 size-4 shrink-0 text-muted-foreground" />
                  <input
                    {...NO_PASSWORD_MANAGER}
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={account ? `搜索 ${account.name || account.email}` : "搜索主题、发件人、AI 摘要"}
                    className="h-full min-w-0 flex-1 bg-transparent px-2 text-[13px] outline-none placeholder:text-muted-foreground/80"
                  />
                  {query ? (
                    <button type="button" onClick={() => setQuery("")} className="mr-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="清除搜索">
                      <IconX className="size-3.5" />
                    </button>
                  ) : (
                    <Kbd className="mr-2">/</Kbd>
                  )}
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-sm" onClick={markAllRead} disabled={!unreadInView} aria-label="当前列表全部标为已读">
                      <IconChecks />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>当前列表全部标为已读</TooltipContent>
                </Tooltip>
              </div>
              {activeChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t px-3 py-2">
                  {activeChips.map((c) => (
                    <span key={c.key} className="inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-accent pr-1 pl-2.5 text-[11.5px] text-accent-foreground">
                      <span className="truncate">{c.label}</span>
                      <button type="button" onClick={() => setFilter({ [c.key]: undefined })} className="rounded-full p-0.5 hover:bg-background/60" aria-label="移除筛选">
                        <IconX className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </>
          }
        >
          <MessageList
            items={items}
            selectedId={selectedId}
            onSelect={select}
            loading={isLoading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onLoadMore={() => !isValidating && void setSize(size + 1)}
            accounts={accounts}
            underBar
            showAccount={!filter.accountId && (accounts?.length ?? 0) > 1}
            empty={
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-[12.5px] text-muted-foreground">
                <IconInbox className="size-8 opacity-40" stroke={1.4} />
                {accounts && accounts.length === 0 ? "尚未添加邮箱" : "没有符合条件的邮件"}
              </div>
            }
          />
        </GlassFrame>
      </section>

      {/* 详情 */}
      <section className={cn("min-w-0 flex-1 flex-col", selectedId ? "flex" : "hidden lg:flex")}>
        {selectedId ? (
          <>
            <div className="flex items-center border-b px-2 py-1.5 lg:hidden">
              <Button variant="ghost" size="sm" onClick={() => select(null)}>
                <IconArrowLeft />
                返回列表
              </Button>
            </div>
            <MessageDetailPane
              key={selectedId}
              id={selectedId}
              replyOpen={replyOpen}
              setReplyOpen={setReplyOpen}
              onChanged={refresh}
              onSender={(address) => setFilter({ sender: address })}
            />
          </>
        ) : (
          <EmptyDetail />
        )}
      </section>
    </div>
  )
}
