"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowBackUp,
  IconArrowRight,
  IconBuildingBank,
  IconBuildingCommunity,
  IconBuildingSkyscraper,
  IconCheck,
  IconCircleCheck,
  IconClock,
  IconFlag,
  IconFlagFilled,
  IconLanguage,
  IconMail,
  IconMailOff,
  IconMailOpened,
  IconNews,
  IconPaperclip,
  IconQuestionMark,
  IconRefresh,
  IconSettingsAutomation,
  IconUser,
} from "@tabler/icons-react"
import { cn } from "cn"
import { SENDER_TYPES } from "@/lib/categories"
import type { SenderType } from "@/lib/db/schema"
import { api } from "@/lib/fetcher"
import { fullTime } from "@/lib/format"
import { nextMorning, setAttention, useMessage, type AttentionAction, type MessageDetail } from "@/hooks/use-data"
import { AISpark, CategoryBadge, ImportanceMeter } from "@/components/mail/indicators"
import { SenderAvatar } from "@/components/mail/sender-avatar"
import { JobStatusPill, MethodPipeline } from "@/components/unsubscribe/job-timeline"
import { UnsubscribeSheet, startUnsubscribe, type UnsubscribeTarget } from "@/components/unsubscribe/unsubscribe-sheet"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { ScrollArea } from "@/components/ui/scroll-area"
import { GlassFrame } from "@/components/shell/glass-frame"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MailBody } from "./mail-body"
import { ReplyComposer } from "./reply-composer"
import { TranslationBar, useMailTranslation } from "./mail-translation"
import { openSettings } from "@/hooks/use-settings-modal"

const SOURCE_ICON: Record<SenderType, typeof IconUser> = {
  person: IconUser,
  company: IconBuildingSkyscraper,
  service: IconSettingsAutomation,
  newsletter: IconNews,
  bank: IconBuildingBank,
  government: IconBuildingCommunity,
  unknown: IconQuestionMark,
}

function ToolButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} className={cn(active && "text-[var(--series-2)]")}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** 来源识别：原始发件地址 → AI 识别出的品牌/机构，用连线表达“识别”的过程。 */
function SourceTrace({ m, onSender }: { m: MessageDetail; onSender?: () => void }) {
  const type = (m.sourceType ?? "unknown") as SenderType
  const Icon = SOURCE_ICON[type] ?? IconQuestionMark
  const recognized = m.aiStatus === "done" && m.sourceName
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-3 ring-1 ring-border/60">
      <SenderAvatar name={m.sourceName || m.fromName || m.fromAddress} address={m.fromAddress} domain={m.sourceDomain} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[14px] font-semibold">{m.fromName || m.fromAddress}</span>
          {recognized && m.sourceName !== m.fromName && (
            <>
              <IconArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium ai-surface">
                <AISpark className="size-3 shrink-0" />
                <span className="truncate">{m.sourceName}</span>
              </span>
            </>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
          <span className="truncate">{m.fromAddress}</span>
          {recognized && (
            <span className="inline-flex items-center gap-1">
              <Icon className="size-3.5" stroke={1.8} />
              {SENDER_TYPES[type]}
              {m.sourceDomain && <span className="opacity-70">· {m.sourceDomain}</span>}
            </span>
          )}
        </div>
      </div>
      {onSender ? (
        <button
          type="button"
          onClick={onSender}
          className="flex shrink-0 flex-col items-center rounded-xl px-2.5 py-1 transition hover:bg-card"
          title="查看此发件人的全部邮件"
        >
          <span className="text-[16px] leading-6 font-semibold tabular-nums">{m.senderCount}</span>
          <span className="text-[10.5px] text-muted-foreground">封往来</span>
        </button>
      ) : (
        <span className="flex shrink-0 flex-col items-center px-2.5 py-1">
          <span className="text-[16px] leading-6 font-semibold tabular-nums">{m.senderCount}</span>
          <span className="text-[10.5px] text-muted-foreground">封往来</span>
        </span>
      )}
    </div>
  )
}

function InsightCard({ m, onRefresh }: { m: MessageDetail; onRefresh: () => void }) {
  const [busy, setBusy] = React.useState(false)
  async function reanalyze() {
    setBusy(true)
    try {
      await api(`/api/messages/${m.id}/analyze`, { method: "POST" })
      onRefresh()
    } catch (e) {
      toast.error("分析失败", { description: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const running = busy || m.aiStatus === "pending" || m.aiStatus === "running"

  return (
    <div className="relative overflow-hidden rounded-2xl p-4 ai-border">
      <div className="pointer-events-none absolute -top-16 -right-10 size-40 rounded-full opacity-[0.1] blur-2xl ai-glow" />
      <div className="relative mb-2.5 flex items-center gap-2">
        <AISpark gradient />
        <span className="text-[12.5px] font-semibold text-ai">AI 摘要</span>
        {m.aiStatus === "done" && (
          <>
            <CategoryBadge category={m.category} className="ml-1" />
            <span className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
              重要度
              <ImportanceMeter value={m.importance} />
            </span>
          </>
        )}
        {m.aiStatus !== "idle" && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-xs" className={cn(m.aiStatus !== "done" && "ml-auto")} onClick={reanalyze} disabled={running} aria-label="重新分析">
                <IconRefresh className={cn(running && "animate-spin")} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>重新分析</TooltipContent>
          </Tooltip>
        )}
      </div>

      {running ? (
        <div className="relative space-y-2">
          <div className="h-3.5 w-11/12 rounded-full bg-muted shimmer" />
          <div className="h-3.5 w-3/4 rounded-full bg-muted shimmer" />
          <div className="h-3.5 w-1/2 rounded-full bg-muted shimmer" />
        </div>
      ) : m.aiStatus === "idle" ? (
        <div className="relative flex items-center gap-3 text-[12.5px]">
          <p className="min-w-0 flex-1 text-muted-foreground">首次同步的历史邮件不自动生成摘要。</p>
          <Button variant="ai" size="xs" onClick={reanalyze}>
            <AISpark className="size-3.5" />
            生成摘要
          </Button>
        </div>
      ) : m.aiStatus === "error" ? (
        <div className="relative flex items-start gap-2 text-[12.5px]">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--status-warning)]" />
          <div className="min-w-0 flex-1">
            <p className="text-foreground/80">{m.aiError ?? "分析失败"}</p>
            {m.aiError?.includes("尚未配置") && (
              <button type="button" onClick={() => openSettings("ai")} className="mt-1 inline-flex items-center gap-1 text-primary hover:underline">
                前往配置 AI 服务 <IconArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="relative space-y-3">
          <p className="text-[14px] leading-6 font-medium">{m.summary}</p>
          {!!m.keyPoints?.length && (
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {m.keyPoints.map((k, i) => (
                <li key={i} className="flex items-start gap-2 rounded-lg bg-card/70 px-2.5 py-1.5 text-[12.5px] leading-5 ring-1 ring-border/60">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--ai)]" />
                  {k}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function UnsubscribeCard({ m, onOpen }: { m: MessageDetail; onOpen: (jobId: number) => void }) {
  const [busy, setBusy] = React.useState(false)
  const job = m.unsubscribeJob
  const done = job?.status === "success"
  const active = job && (job.status === "queued" || job.status === "running")

  async function start() {
    setBusy(true)
    try {
      onOpen(await startUnsubscribe(m.id))
    } catch (e) {
      toast.error("无法开始退订", { description: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/50 px-4 py-3 ring-1 ring-border/60">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-xl"
        style={{ color: "var(--series-2)", background: "color-mix(in oklab, var(--series-2) 13%, transparent)" }}
      >
        <IconMailOff className="size-[18px]" stroke={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold">{done ? "已退订此发件方" : m.isAd ? "这是一封营销邮件，可以退订" : "此发件方支持退订"}</div>
        <div className="mt-1">
          <MethodPipeline methods={m.unsubscribeMethods} job={job} size="sm" />
        </div>
      </div>
      {job && (active || job.status !== "success") ? (
        <button type="button" onClick={() => onOpen(job.id)}>
          <JobStatusPill status={job.status} />
        </button>
      ) : null}
      {done ? (
        <Button size="sm" variant="ghost" onClick={() => onOpen(job!.id)}>
          查看记录
        </Button>
      ) : !active ? (
        <Button size="sm" onClick={start} disabled={busy}>
          <IconMailOff />
          {job ? "再次退订" : "一键退订"}
        </Button>
      ) : null}
    </div>
  )
}

/** 需要关注的邮件：显示 AI 给出的待办原因与处理状态，可在此标记已处理或推迟，状态与概览简报同步。 */
function AttentionBar({ m, onChanged }: { m: MessageDetail; onChanged: () => void }) {
  const done = !!m.doneAt
  // 接口只返回未到期的推迟时间
  const snoozed = !done && !!m.snoozeUntil
  const color = done ? "var(--status-good)" : "var(--status-warning)"
  async function act(a: AttentionAction) {
    try {
      await setAttention(m.id, a)
      onChanged()
    } catch (e) {
      toast.error("操作失败", { description: (e as Error).message })
    }
  }
  return (
    <div
      className="flex items-center gap-3 rounded-2xl px-4 py-2.5"
      style={{ background: `color-mix(in oklab, ${color} 8%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 28%, transparent)` }}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg" style={{ color, background: `color-mix(in oklab, ${color} 16%, transparent)` }}>
        {done ? <IconCircleCheck className="size-4" stroke={2} /> : snoozed ? <IconClock className="size-4" stroke={2} /> : <IconAlertCircle className="size-4" stroke={2} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className={cn("truncate text-[13px] font-medium", done && "text-muted-foreground line-through decoration-foreground/30")}>{m.attentionReason || "需要处理"}</div>
        <div className="text-[11.5px] text-muted-foreground">
          {done ? (m.answered ? "已回复，已从简报待办中移除" : "已处理，已从简报待办中移除") : snoozed ? "已推迟到明天早上 9:00" : "简报待办 · 回复后自动完成"}
        </div>
      </div>
      {done ? (
        <Button size="sm" variant="ghost" onClick={() => act({ action: "undo" })}>
          <IconArrowBackUp />
          撤销
        </Button>
      ) : (
        <>
          <Button size="sm" variant="ghost" onClick={() => act(snoozed ? { action: "unsnooze" } : { action: "snooze", until: nextMorning() })}>
            {snoozed ? <IconArrowBackUp /> : <IconClock />}
            {snoozed ? "取消推迟" : "稍后"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => act({ action: "done" })}>
            <IconCheck />
            标记已处理
          </Button>
        </>
      )}
    </div>
  )
}

export function MessageDetailPane({
  id,
  replyOpen,
  setReplyOpen,
  onChanged,
  onSender,
}: {
  id: number
  replyOpen: boolean
  setReplyOpen: (open: boolean) => void
  onChanged: () => void
  /** 不传时「封往来」只展示数量，例如已按发件方筛选的弹窗 */
  onSender?: (address: string) => void
}) {
  const { data: m, isLoading, mutate } = useMessage(id)
  const [sheet, setSheet] = React.useState<UnsubscribeTarget | null>(null)
  const translation = useMailTranslation(id)

  async function patch(change: { seen?: boolean; flagged?: boolean }) {
    if (!m) return
    await mutate({ ...m, ...change }, { revalidate: false })
    await api(`/api/messages/${m.id}`, { method: "PATCH", json: change }).catch((e) => toast.error(e.message))
    onChanged()
  }

  const onKey = React.useEffectEvent((e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (!m || e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, [contenteditable=true], [role=dialog]")) return
    if (e.key === "u") void patch({ seen: !m.seen })
    else if (e.key === "s") void patch({ flagged: !m.flagged })
    else if (e.key === "t") translation.toggle()
    else if (e.key === "r") {
      e.preventDefault()
      setReplyOpen(true)
    }
  })
  React.useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function openSheet(jobId: number) {
    if (!m) return
    setSheet({
      jobId,
      messageId: m.id,
      name: m.sourceName || m.fromName || m.fromAddress,
      address: m.fromAddress,
      domain: m.sourceDomain,
      methods: m.unsubscribeMethods,
    })
    void mutate()
  }

  if (isLoading || !m) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  return (
    <GlassFrame
      bar={
        <div className="flex items-center gap-1 px-4 py-2">
          {m.account && (
            <span className="mr-auto inline-flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full" style={{ background: `var(--series-${(m.account.color % 8) + 1})` }} />
              <span className="truncate">{m.account.email}</span>
            </span>
          )}
          <ToolButton label={translation.shown ? "显示原文 (T)" : "翻译 (T)"} onClick={translation.toggle} active={translation.shown}>
            <IconLanguage />
          </ToolButton>
          <ToolButton label={m.seen ? "标为未读 (U)" : "标为已读 (U)"} onClick={() => patch({ seen: !m.seen })}>
            {m.seen ? <IconMail /> : <IconMailOpened />}
          </ToolButton>
          <ToolButton label={m.flagged ? "取消标记 (S)" : "标记 (S)"} onClick={() => patch({ flagged: !m.flagged })} active={m.flagged}>
            {m.flagged ? <IconFlagFilled /> : <IconFlag />}
          </ToolButton>
          <Button size="sm" variant="outline" className="ml-1" onClick={() => setReplyOpen(true)}>
            <IconArrowBackUp />
            AI 回复
            <Kbd className="ml-0.5">R</Kbd>
          </Button>
        </div>
      }
    >
      <ScrollArea className="min-h-0 flex-1" underBar>
        <motion.article
          key={m.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className={cn("mx-auto max-w-[860px] space-y-4 px-6 pt-5", replyOpen ? "pb-[360px]" : "pb-8")}
        >
          <div>
            <h2 className="text-[20px] leading-snug font-semibold tracking-tight text-balance">{m.subject || "（无主题）"}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
              <span>{fullTime(m.date)}</span>
              {m.toText && <span className="truncate">收件人 {m.toText}</span>}
              {m.hasAttachments && (
                <span className="inline-flex items-center gap-1">
                  <IconPaperclip className="size-3.5" />
                  含附件
                </span>
              )}
            </div>
          </div>

          {m.attention && !m.isAd && <AttentionBar m={m} onChanged={onChanged} />}
          <SourceTrace m={m} onSender={onSender && (() => onSender(m.fromAddress))} />
          <InsightCard m={m} onRefresh={() => void mutate().then(onChanged)} />
          {m.unsubscribeMethods.length > 0 && <UnsubscribeCard m={m} onOpen={openSheet} />}
          <MailBody
            html={m.html}
            text={m.text ?? m.snippet}
            sender={m.fromAddress}
            policy={m.remoteImages}
            onDocument={translation.attach}
            banner={<TranslationBar t={translation} />}
            onTrust={async (entry) => {
              try {
                await api("/api/settings/mail", { method: "PUT", json: { trust: entry } })
                toast.success(`已信任 ${entry}`, { description: "来自该来源的远程图片将自动加载" })
                void mutate()
                return true
              } catch (e) {
                toast.error((e as Error).message)
                return false
              }
            }}
          />
        </motion.article>
      </ScrollArea>

      <AnimatePresence>
        {replyOpen && (
          <motion.div
            key="reply"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="absolute inset-x-0 bottom-0 px-4 pb-4"
          >
            <div className="mx-auto max-w-[860px]">
              <ReplyComposer key={m.id} message={m} onClose={() => setReplyOpen(false)} onSent={() => setReplyOpen(false)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
    </GlassFrame>
  )
}
