"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  IconBolt,
  IconMailForward,
  IconWorldWww,
  IconCheck,
  IconX,
  IconHandStop,
  IconInfoCircle,
  IconPointer,
  IconBulb,
} from "@tabler/icons-react"
import { cn } from "cn"
import type { UnsubscribeMethod, UnsubscribeStep } from "@/lib/db/schema"
import type { JobView } from "@/hooks/use-data"
import { AISpark } from "@/components/mail/indicators"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

export const METHOD_META: Record<UnsubscribeMethod, { label: string; short: string; icon: typeof IconBolt; hint: string }> = {
  "one-click": { label: "标准一键退订", short: "一键", icon: IconBolt, hint: "RFC 8058：向发件方声明的地址发送一次 POST 请求，无需打开网页" },
  mailto: { label: "退订邮件", short: "邮件", icon: IconMailForward, hint: "按 List-Unsubscribe 中的邮箱地址自动发送一封退订邮件" },
  browser: { label: "AI 后台浏览器", short: "AI", icon: IconWorldWww, hint: "AI 在后台浏览器中打开退订页面，识别并点击退订按钮" },
}

const ORDER: UnsubscribeMethod[] = ["one-click", "mailto", "browser"]

export type JobStatus = JobView["status"]

export const STATUS_META: Record<JobStatus, { label: string; color: string }> = {
  queued: { label: "排队中", color: "var(--ai-via)" },
  running: { label: "退订中", color: "var(--ai-via)" },
  success: { label: "已退订", color: "var(--status-good)" },
  failed: { label: "失败", color: "var(--status-critical)" },
  manual: { label: "需手动处理", color: "var(--status-warning)" },
}

type NodeState = "unavailable" | "idle" | "active" | "success" | "error" | "skipped"

function nodeStates(methods: UnsubscribeMethod[], job?: Pick<JobView, "status" | "method" | "steps"> | null) {
  const states = {} as Record<UnsubscribeMethod, NodeState>
  const done = job && (job.status === "success" || job.status === "failed" || job.status === "manual")
  for (const m of ORDER) {
    if (!methods.includes(m)) {
      states[m] = "unavailable"
      continue
    }
    const steps = job?.steps.filter((s) => s.method === m) ?? []
    if (!steps.length) states[m] = done ? "skipped" : "idle"
    else if (steps.some((s) => s.kind === "success")) states[m] = "success"
    else if (steps.some((s) => s.kind === "error") || (done && job?.method !== m)) states[m] = "error"
    else if (done) states[m] = job?.status === "success" ? "success" : "error"
    else states[m] = "active"
  }
  return states
}

/** 三层退订管线：可用方式点亮，执行中的节点显示流光，成功/失败用状态色标记。 */
export function MethodPipeline({
  methods,
  job,
  size = "md",
}: {
  methods: UnsubscribeMethod[]
  job?: Pick<JobView, "status" | "method" | "steps"> | null
  size?: "sm" | "md"
}) {
  const states = nodeStates(methods, job)
  const sm = size === "sm"
  return (
    <div className="flex items-center">
      {ORDER.map((m, i) => {
        const meta = METHOD_META[m]
        const s = states[m]
        const Icon = s === "success" ? IconCheck : s === "error" ? IconX : meta.icon
        const color =
          s === "success"
            ? "var(--status-good)"
            : s === "error"
              ? "var(--status-critical)"
              : s === "unavailable"
                ? "color-mix(in oklab, var(--foreground) 22%, transparent)"
                : "var(--foreground)"
        return (
          <React.Fragment key={m}>
            {i > 0 && (
              <div
                className={cn("relative overflow-hidden rounded-full", sm ? "mx-1 h-[2px] w-3" : "mx-1.5 h-[2px] w-6")}
                style={{ background: "color-mix(in oklab, var(--foreground) 10%, transparent)" }}
              >
                {states[ORDER[i - 1]] === "error" && s !== "unavailable" && s !== "skipped" && (
                  <motion.div
                    className="absolute inset-0 ai-gradient"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    style={{ transformOrigin: "left" }}
                    transition={{ duration: 0.5 }}
                  />
                )}
              </div>
            )}
            <div
              title={`${meta.label}${s === "unavailable" ? "（此发件方未提供）" : ""}\n${meta.hint}`}
              className={cn(
                "relative flex items-center justify-center rounded-full",
                sm ? "size-6" : "h-7 gap-1.5 pr-2.5 pl-2",
                s === "active" && "ai-border"
              )}
              style={{
                color,
                background:
                  s === "success"
                    ? "color-mix(in oklab, var(--status-good) 14%, transparent)"
                    : s === "error"
                      ? "color-mix(in oklab, var(--status-critical) 12%, transparent)"
                      : s === "active"
                        ? undefined
                        : s === "unavailable"
                          ? "transparent"
                          : "color-mix(in oklab, var(--foreground) 6%, transparent)",
                outline: s === "unavailable" ? "1px dashed color-mix(in oklab, var(--foreground) 16%, transparent)" : undefined,
                outlineOffset: -1,
              }}
            >
              {s === "active" && <span className="absolute inset-0 rounded-full shimmer" />}
              <Icon className={cn("relative", sm ? "size-3.5" : "size-3.5")} stroke={2} />
              {!sm && <span className="relative text-[11.5px] font-medium">{meta.short}</span>}
            </div>
          </React.Fragment>
        )
      })}
    </div>
  )
}

const STEP_ICON: Record<UnsubscribeStep["kind"], { icon: typeof IconInfoCircle; color: string }> = {
  info: { icon: IconInfoCircle, color: "var(--muted-foreground)" },
  action: { icon: IconPointer, color: "var(--series-1)" },
  thought: { icon: IconBulb, color: "var(--ai-from)" },
  success: { icon: IconCheck, color: "var(--status-good)" },
  error: { icon: IconX, color: "var(--status-critical)" },
}

/** 任务步骤时间线：AI 的思考、浏览器动作与截图按时间排列。 */
export function JobTimeline({ job }: { job: JobView }) {
  const [shot, setShot] = React.useState<string | null>(null)
  const running = job.status === "queued" || job.status === "running"
  const start = job.steps[0]?.at ?? new Date(job.createdAt).getTime()
  return (
    <>
      <ol className="relative">
        <AnimatePresence initial={false}>
          {job.steps.map((step, i) => {
            const meta = STEP_ICON[step.kind]
            const Icon = meta.icon
            const last = i === job.steps.length - 1
            return (
              <motion.li
                key={`${step.at}-${i}`}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="relative flex gap-3 pb-3.5"
              >
                {(!last || running) && (
                  <span className="absolute top-6 bottom-0 left-[11px] w-px bg-border" aria-hidden />
                )}
                <span
                  className="relative mt-0.5 flex size-[23px] shrink-0 items-center justify-center rounded-full"
                  style={{ color: meta.color, background: `color-mix(in oklab, ${meta.color} 13%, transparent)` }}
                >
                  <Icon className="size-3.5" stroke={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <p
                      className={cn(
                        "min-w-0 flex-1 text-[13px] leading-5 break-words",
                        step.kind === "thought" && "text-muted-foreground italic"
                      )}
                    >
                      {step.text}
                    </p>
                    <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                      +{((step.at - start) / 1000).toFixed(1)}s
                    </span>
                  </div>
                  {step.screenshot && (
                    <button
                      type="button"
                      onClick={() => setShot(step.screenshot!)}
                      className="group mt-2 block overflow-hidden rounded-lg ring-1 ring-border transition hover:ring-primary/50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/unsubscribe/shot/${step.screenshot}`}
                        alt="退订页面截图"
                        className="h-28 w-auto max-w-full object-cover object-top transition group-hover:scale-[1.02]"
                        loading="lazy"
                      />
                    </button>
                  )}
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
        {running && (
          <li className="flex items-center gap-3">
            <span className="relative flex size-[23px] items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full ai-gradient opacity-30" />
              <AISpark className="relative size-4" />
            </span>
            <span className="text-[13px] ai-text font-medium">
              {job.status === "queued" ? "等待开始…" : "AI 正在处理…"}
            </span>
          </li>
        )}
      </ol>
      <Dialog open={!!shot} onOpenChange={(o) => !o && setShot(null)}>
        <DialogContent className="max-w-[min(92vw,1100px)] p-2 sm:max-w-[min(92vw,1100px)]">
          <DialogTitle className="sr-only">退订页面截图</DialogTitle>
          {shot && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/unsubscribe/shot/${shot}`} alt="退订页面截图" className="max-h-[80vh] w-full rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export function JobStatusPill({ status, className }: { status: JobStatus; className?: string }) {
  const meta = STATUS_META[status]
  const Icon = status === "success" ? IconCheck : status === "failed" ? IconX : status === "manual" ? IconHandStop : null
  const running = status === "queued" || status === "running"
  return (
    <span
      className={cn(
        "relative inline-flex h-6 items-center gap-1.5 overflow-hidden rounded-full px-2.5 text-[11.5px] font-medium",
        className
      )}
      style={{ color: running ? undefined : meta.color, background: `color-mix(in oklab, ${meta.color} 13%, transparent)` }}
    >
      {running && <span className="absolute inset-0 shimmer" />}
      {Icon ? <Icon className="relative size-3.5" stroke={2.2} /> : <AISpark className="relative size-3.5" />}
      <span className={cn("relative", running && "ai-text")}>{meta.label}</span>
    </span>
  )
}
