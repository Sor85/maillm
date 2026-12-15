"use client"

import * as React from "react"
import { motion } from "motion/react"
import { toast } from "sonner"
import { IconAlertTriangle, IconLoader2, IconPlayerPlay, IconRefresh, IconSettings } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { openSettings } from "@/hooks/use-settings-modal"
import { useAnalysis, type AnalysisOverview } from "@/hooks/use-data"
import { AISpark, Ring } from "@/components/mail/indicators"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

const STATUS: { key: keyof AnalysisOverview["counts"]; label: string; color: string }[] = [
  { key: "done", label: "已完成", color: "var(--ai)" },
  { key: "running", label: "分析中", color: "var(--series-3)" },
  { key: "pending", label: "待分析", color: "color-mix(in oklab, var(--foreground) 22%, transparent)" },
  { key: "error", label: "失败", color: "var(--status-critical)" },
]

/** 概览页 AI 分析详情：各状态数量、本轮进度、失败原因，以及手动继续分析与重试失败。 */
export function AnalysisDialog({ open, onOpenChange, onChanged }: { open: boolean; onOpenChange: (open: boolean) => void; onChanged?: () => void }) {
  const { data, mutate } = useAnalysis(open)
  const [busy, setBusy] = React.useState<null | "continue" | "retry" | "history">(null)

  const DONE_TEXT = { continue: "已开始分析待分析邮件", retry: "失败邮件已重新加入分析队列", history: "历史邮件已加入分析队列" }

  async function run(kind: "continue" | "retry" | "history") {
    setBusy(kind)
    try {
      const json = { retryFailed: kind === "retry", history: kind === "history" }
      await mutate(await api<AnalysisOverview>("/api/analysis", { method: "POST", json }), { revalidate: false })
      onChanged?.()
      toast.success(DONE_TEXT[kind])
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const c = data?.counts
  const q = data?.queue
  const progress = data && data.total ? data.counts.done / data.total : 0
  const remaining = c ? c.pending + c.running : 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 text-[14px] leading-[1.55] sm:max-w-[520px]">
        <DialogHeader className="px-5 pt-5 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <AISpark className="size-4" />
            AI 分析
          </DialogTitle>
          <DialogDescription>为新收到的邮件生成摘要与要点、识别来源、分类并判断是否为广告。</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 pb-5">
          {data && c && q ? (
            <>
              <div className="flex items-center gap-4">
                <Ring value={progress} size={68} stroke={6} color="var(--ai)">
                  <span className="text-[13px] font-semibold tabular-nums">{Math.floor(progress * 100)}%</span>
                </Ring>
                <div className="min-w-0 flex-1">
                  <div className="text-[20px] leading-7 font-semibold tabular-nums">
                    {c.done}
                    <span className="text-[14px] font-normal text-muted-foreground"> / {data.total} 封</span>
                  </div>
                  <div className="text-[12.5px] text-muted-foreground">
                    {q.running ? (
                      <span className="flex items-center gap-1.5 text-ai">
                        <IconLoader2 className="size-3.5 animate-spin" />
                        正在分析{q.total > 0 && ` · 本轮 ${q.processed}/${q.total}`}
                      </span>
                    ) : remaining ? (
                      `${remaining} 封待分析${data.autoAnalyze ? "" : "，自动分析已关闭"}`
                    ) : c.error ? (
                      `${c.error} 封分析失败`
                    ) : (
                      "全部邮件已完成分析"
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                  {STATUS.map((s) =>
                    c[s.key] ? (
                      <motion.div
                        key={s.key}
                        className="h-full"
                        style={{ background: s.color }}
                        initial={false}
                        animate={{ width: `${(c[s.key] / data.total) * 100}%` }}
                        transition={{ type: "spring", stiffness: 160, damping: 26 }}
                      />
                    ) : null
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {STATUS.map((s) => (
                    <div key={s.key} className="rounded-xl bg-muted/50 px-3 py-2 ring-1 ring-border/60">
                      <div className="text-[17px] leading-6 font-semibold tabular-nums">{c[s.key]}</div>
                      <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                        <span className="size-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
                        {s.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {c.idle > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2 text-[12px] ring-1 ring-border/60">
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    另有 <span className="font-medium text-foreground tabular-nums">{c.idle}</span> 封首次同步的历史邮件未分析，历史邮件不自动生成摘要
                  </span>
                  <Button type="button" variant="outline" size="xs" onClick={() => run("history")} disabled={!!busy || !data.configured || q.running}>
                    {busy === "history" ? <IconLoader2 className="animate-spin" /> : <IconPlayerPlay />}
                    分析历史邮件
                  </Button>
                </div>
              )}

              {data.errors.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-medium tracking-wide text-muted-foreground">失败原因</div>
                  <ul className="space-y-1">
                    {data.errors.map((e) => (
                      <li key={e.error} className="flex items-start gap-2 rounded-lg bg-destructive/5 px-2.5 py-1.5 text-[12px] ring-1 ring-destructive/20">
                        <IconAlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                        <span className="line-clamp-2 min-w-0 flex-1 break-all" title={e.error}>
                          {e.error}
                        </span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">{e.n} 封</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2 text-[12px] ring-1 ring-border/60">
                <span className={cn("size-1.5 shrink-0 rounded-full", data.configured ? "bg-[var(--status-good)]" : "bg-[var(--status-warning)]")} />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {data.configured ? (
                    <>
                      模型 <span className="font-mono text-foreground">{data.model}</span> · 自动分析新邮件{data.autoAnalyze ? "已开启" : "已关闭"}
                    </>
                  ) : (
                    "AI 服务尚未配置，需填写模型与 API Key"
                  )}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-muted-foreground"
                  onClick={() => {
                    onOpenChange(false)
                    openSettings("ai")
                  }}
                >
                  <IconSettings />
                  AI 设置
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <Skeleton className="h-[68px] w-full rounded-xl" />
              <Skeleton className="h-[72px] w-full rounded-xl" />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t bg-muted/40 px-5 py-3">
          <span className="mr-auto min-w-0 truncate text-[11.5px] text-muted-foreground">手动分析不受自动分析开关限制</span>
          {!!c?.error && (
            <Button type="button" variant="outline" size="sm" onClick={() => run("retry")} disabled={!!busy || !data?.configured}>
              {busy === "retry" ? <IconLoader2 className="animate-spin" /> : <IconRefresh />}
              重试失败 {c.error} 封
            </Button>
          )}
          <Button type="button" variant="ai" size="sm" onClick={() => run("continue")} disabled={!!busy || !data?.configured || !c?.pending || q?.running}>
            {busy === "continue" || q?.running ? <IconLoader2 className="animate-spin" /> : <IconPlayerPlay />}
            {q?.running ? "分析中" : c?.pending ? `继续分析 ${c.pending} 封` : "没有待分析邮件"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
