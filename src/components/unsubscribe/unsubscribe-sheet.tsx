"use client"

import * as React from "react"
import { IconExternalLink, IconRefresh } from "@tabler/icons-react"
import { toast } from "sonner"
import { mutate } from "swr"
import type { UnsubscribeMethod } from "@/lib/db/schema"
import { useJob } from "@/hooks/use-data"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { JobStatusPill, JobTimeline, METHOD_META, MethodPipeline } from "./job-timeline"

export interface UnsubscribeTarget {
  jobId: number | null
  messageId: number | null
  name: string
  address: string
  domain?: string | null
  methods: UnsubscribeMethod[]
}

/** 发起退订任务；同一发件人已有进行中的任务时后端直接返回该任务。 */
export async function startUnsubscribe(messageId: number) {
  const job = await api<{ id: number }>(`/api/messages/${messageId}/unsubscribe`, { method: "POST" })
  void mutate((key) => typeof key === "string" && (key.startsWith("/api/subscriptions") || key.startsWith("/api/messages")))
  return job.id
}

export function UnsubscribeSheet({
  target,
  onOpenChange,
  onJobChange,
}: {
  target: UnsubscribeTarget | null
  onOpenChange: (open: boolean) => void
  onJobChange?: (jobId: number) => void
}) {
  const { data: job, isLoading } = useJob(target?.jobId ?? null)
  const [retrying, setRetrying] = React.useState(false)
  const finished = job && (job.status === "failed" || job.status === "manual")
  const lastUrl = React.useMemo(() => {
    const text = job?.steps.map((s) => s.text).join("\n") ?? ""
    return text.match(/https?:\/\/[^\s)）」"]+/g)?.at(-1) ?? null
  }, [job])

  React.useEffect(() => {
    if (job && job.status !== "queued" && job.status !== "running") {
      void mutate((key) => typeof key === "string" && key.startsWith("/api/subscriptions"))
    }
  }, [job?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  async function retry() {
    if (!target?.messageId) return
    setRetrying(true)
    try {
      const id = await startUnsubscribe(target.messageId)
      onJobChange?.(id)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <Sheet open={!!target} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-md">
        {target && (
          <>
            <SheetHeader className="gap-3 border-b px-5 pt-5 pb-4">
              <div className="flex items-center gap-3 pr-8">
                <SenderAvatar name={target.name} address={target.address} domain={target.domain} size={40} />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-[15px]">退订 {target.name}</SheetTitle>
                  <SheetDescription className="truncate text-xs">{target.address}</SheetDescription>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <MethodPipeline methods={target.methods} job={job} />
                {job && <JobStatusPill status={job.status} />}
              </div>
            </SheetHeader>
            <ScrollArea className="min-h-0 flex-1">
              <div className="px-5 py-4">
                {isLoading || !job ? (
                  <div className="space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex gap-3">
                        <Skeleton className="size-6 rounded-full" />
                        <Skeleton className="h-5 flex-1" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <JobTimeline job={job} />
                    <div className="mt-2 rounded-xl bg-muted/60 p-3 text-[12px] leading-5 text-muted-foreground">
                      <p className="mb-1.5 font-medium text-foreground/80">退订顺序</p>
                      {(["one-click", "mailto", "browser"] as const).map((m) => {
                        const Icon = METHOD_META[m].icon
                        return (
                          <p key={m} className="flex gap-2">
                            <Icon className="mt-0.5 size-3.5 shrink-0" />
                            <span>
                              <span className="text-foreground/80">{METHOD_META[m].label}</span>：{METHOD_META[m].hint}
                            </span>
                          </p>
                        )
                      })}
                    </div>
                  </>
                )}
              </div>
            </ScrollArea>
            {job && (
              <div className="flex items-center gap-2 border-t px-5 py-3">
                <span className="flex-1 text-xs text-muted-foreground">
                  {job.finishedAt ? `完成于 ${ago(job.finishedAt)}` : `创建于 ${ago(job.createdAt)}`}
                </span>
                {finished && lastUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={lastUrl} target="_blank" rel="noreferrer noopener">
                      <IconExternalLink />
                      手动打开退订页
                    </a>
                  </Button>
                )}
                {finished && target.messageId && (
                  <Button size="sm" onClick={retry} disabled={retrying}>
                    <IconRefresh className={retrying ? "animate-spin" : undefined} />
                    重试
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
