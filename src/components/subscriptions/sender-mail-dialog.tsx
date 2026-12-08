"use client"

import * as React from "react"
import Link from "next/link"
import { mutate as globalMutate } from "swr"
import { IconArrowLeft, IconArrowUpRight, IconInbox } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { useAccounts, useMessages, type Subscription } from "@/hooks/use-data"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { MessageList } from "@/components/inbox/message-list"
import { MessageDetailPane } from "@/components/inbox/message-detail"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** 订阅卡片的邮件预览：在模态窗口内查看该发件方发到对应账户的全部邮件，左列表右详情。 */
export function SenderMailDialog({ sub, onOpenChange, onChanged }: { sub: Subscription | null; onOpenChange: (open: boolean) => void; onChanged?: () => void }) {
  return (
    <Dialog open={!!sub} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(820px,calc(100dvh-3rem))] flex-col gap-0 overflow-hidden p-0 text-[14px] leading-[1.55] sm:max-w-[min(1120px,calc(100%-3rem))]">
        {sub && <Body key={`${sub.accountId}:${sub.address}`} sub={sub} onChanged={onChanged} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({ sub, onChanged }: { sub: Subscription; onChanged?: () => void }) {
  const { data: accounts } = useAccounts()
  const account = accounts?.find((a) => a.id === sub.accountId)
  const filter = React.useMemo(() => ({ accountId: sub.accountId, sender: sub.address }), [sub.accountId, sub.address])
  const { data: pages, size, setSize, isLoading, isValidating, mutate } = useMessages(filter)
  const items = React.useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages])
  const hasMore = !!pages?.at(-1)?.nextCursor
  const [picked, setSelectedId] = React.useState<number | null>(null)
  const [replyOpen, setReplyOpen] = React.useState(false)
  // 弹窗只在客户端打开后渲染，可直接读取视口宽度
  const [wide] = React.useState(() => window.matchMedia("(min-width: 768px)").matches)
  // 宽屏下未选择时默认打开最新一封；窄屏先显示列表
  const selectedId = picked ?? (wide ? (items[0]?.id ?? null) : null)

  // 打开即标记已读（每封只触发一次），与收件箱一致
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
      onChanged?.()
    })
  }, [selectedId, items, mutate, onChanged])

  function select(id: number) {
    setReplyOpen(false)
    setSelectedId(id)
  }

  const refresh = () => {
    void mutate()
    void globalMutate("/api/accounts")
    onChanged?.()
  }

  return (
    <>
      <DialogHeader className="flex-row items-center gap-3 border-b px-5 py-3.5 pr-14 text-left">
        <SenderAvatar name={sub.name} address={sub.address} domain={sub.domain} size={36} />
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate">{sub.name}</DialogTitle>
          <DialogDescription className="truncate text-[12px]">
            {sub.address} · {sub.total} 封{account ? ` · 收件 ${account.name || account.email}` : ""}
          </DialogDescription>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/inbox?account=${sub.accountId}&sender=${encodeURIComponent(sub.address)}`}>
            <IconArrowUpRight />
            在收件箱中打开
          </Link>
        </Button>
      </DialogHeader>

      <div className="flex min-h-0 flex-1">
        <section className={cn("min-w-0 shrink-0 flex-col border-r pt-1 md:flex md:w-[340px]", selectedId ? "hidden" : "flex w-full")}>
          <MessageList
            items={items}
            selectedId={selectedId}
            onSelect={select}
            loading={isLoading}
            loadingMore={isValidating && size > (pages?.length ?? 0)}
            hasMore={hasMore}
            onLoadMore={() => !isValidating && void setSize(size + 1)}
            showAccount={false}
            empty={
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-[12.5px] text-muted-foreground">
                <IconInbox className="size-8 opacity-40" stroke={1.4} />
                没有来自该发件方的邮件
              </div>
            }
          />
        </section>

        <section className={cn("relative min-w-0 flex-1 flex-col", selectedId ? "flex" : "hidden md:flex")}>
          {selectedId ? (
            <>
              <div className="flex items-center border-b px-2 py-1.5 md:hidden">
                <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
                  <IconArrowLeft />
                  返回列表
                </Button>
              </div>
              <MessageDetailPane key={selectedId} id={selectedId} replyOpen={replyOpen} setReplyOpen={setReplyOpen} onChanged={refresh} />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-[12.5px] text-muted-foreground">选择一封邮件查看</div>
          )}
        </section>
      </div>
    </>
  )
}
