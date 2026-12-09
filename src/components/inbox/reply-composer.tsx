"use client"

import * as React from "react"
import { toast } from "sonner"
import { mutate } from "swr"
import {
  IconBolt,
  IconBriefcase,
  IconHandStop,
  IconMoodSmile,
  IconPlayerStopFilled,
  IconSend,
  IconWand,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import type { MessageDetail } from "@/hooks/use-data"
import { AISpark } from "@/components/mail/indicators"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { NO_PASSWORD_MANAGER } from "@/lib/password-manager"

const TONES = [
  { id: "friendly", label: "友好", icon: IconMoodSmile, color: "var(--series-3)" },
  { id: "formal", label: "正式", icon: IconBriefcase, color: "var(--series-1)" },
  { id: "concise", label: "简洁", icon: IconBolt, color: "var(--series-4)" },
  { id: "decline", label: "婉拒", icon: IconHandStop, color: "var(--series-8)" },
] as const

type Tone = (typeof TONES)[number]["id"]

function addressOf(raw: string | null | undefined) {
  if (!raw) return ""
  return raw.match(/<([^>]+)>/)?.[1] ?? raw.trim()
}

export function ReplyComposer({ message, onClose, onSent }: { message: MessageDetail; onClose: () => void; onSent: () => void }) {
  const [tone, setTone] = React.useState<Tone>("friendly")
  const [intent, setIntent] = React.useState("")
  const [text, setText] = React.useState("")
  const [to, setTo] = React.useState(() => addressOf(message.replyTo) || message.fromAddress)
  const [subject, setSubject] = React.useState(() => (/^(re|回复)[:：]/i.test(message.subject) ? message.subject : `Re: ${message.subject}`))
  const [streaming, setStreaming] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const abort = React.useRef<AbortController | null>(null)
  const area = React.useRef<HTMLTextAreaElement>(null)

  React.useEffect(() => () => abort.current?.abort(), [])

  async function generate(polish = false) {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setStreaming(true)
    const draft = polish ? text : undefined
    setText("")
    try {
      const res = await fetch(`/api/messages/${message.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tone, intent: intent || undefined, draft }),
        signal: ctrl.signal,
      })
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error ?? `生成失败（${res.status}）`)
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let acc = ""
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        acc += value
        setText(acc)
        const el = area.current
        if (el) el.scrollTop = el.scrollHeight
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error("AI 回复生成失败", { description: (e as Error).message })
        if (draft) setText(draft)
      }
    } finally {
      setStreaming(false)
    }
  }

  async function send() {
    if (!message.account || !text.trim() || !to.trim()) return
    setSending(true)
    try {
      const refs = [message.references, message.messageId].filter(Boolean).join(" ")
      await api("/api/send", {
        method: "POST",
        json: {
          accountId: message.account.id,
          to,
          subject,
          text,
          inReplyTo: message.messageId,
          references: refs || null,
          replyToId: message.id,
        },
      })
      toast.success("回复已发送", { description: `${message.account.email} → ${to}` })
      // 回复后原邮件标记为已回复，需要关注的邮件随之从简报待办中移除
      void mutate(`/api/messages/${message.id}`)
      void mutate("/api/attention")
      onSent()
    } catch (e) {
      toast.error("发送失败", { description: (e as Error).message })
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="rounded-2xl bg-card shadow-[0_-8px_32px_-12px_oklch(0.2_0.02_270/22%)] ring-1 ring-border"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault()
          void send()
        }
        if (e.key === "Escape") onClose()
      }}
    >
      <div className="flex items-center gap-2 border-b border-border/70 px-4 py-2.5">
        <AISpark />
        <span className="text-[13px] font-semibold">AI 回复</span>
        <span className="ml-1 truncate text-[12px] text-muted-foreground">从 {message.account?.email}</span>
        <Button variant="ghost" size="icon-xs" className="ml-auto" onClick={onClose} aria-label="关闭">
          <IconX />
        </Button>
      </div>

      <div className="space-y-2.5 px-4 pt-3">
        <div className="grid grid-cols-[48px_1fr] items-center gap-y-1.5 text-[12.5px]">
          <label htmlFor="reply-to" className="text-muted-foreground">收件人</label>
          <input {...NO_PASSWORD_MANAGER} id="reply-to" value={to} onChange={(e) => setTo(e.target.value)} className="h-7 rounded-md bg-transparent px-1.5 outline-none focus:bg-muted/60" />
          <label htmlFor="reply-subject" className="text-muted-foreground">主题</label>
          <input {...NO_PASSWORD_MANAGER} id="reply-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-7 rounded-md bg-transparent px-1.5 outline-none focus:bg-muted/60" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TONES.map((t) => {
            const Icon = t.icon
            const active = tone === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTone(t.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium ring-1 transition",
                  active ? "ring-transparent" : "text-muted-foreground ring-border hover:text-foreground"
                )}
                style={active ? { color: t.color, background: `color-mix(in oklab, ${t.color} 14%, transparent)` } : undefined}
              >
                <Icon className="size-3.5" stroke={2} />
                {t.label}
              </button>
            )
          })}
          <input
            {...NO_PASSWORD_MANAGER}
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), void generate())}
            placeholder="回复要点（可选），例如：同意周四下午开会"
            className="h-7 min-w-[180px] flex-1 rounded-full bg-muted/70 px-3 text-[12px] outline-none placeholder:text-muted-foreground/70 focus:ring-1 focus:ring-ring/40"
          />
        </div>

        <div className="relative">
          <textarea
            {...NO_PASSWORD_MANAGER}
            ref={area}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={streaming}
            placeholder="点击「AI 生成」起草回复，或直接输入后让 AI 润色"
            className={cn(
              "block h-44 w-full resize-none rounded-xl bg-muted/40 px-3.5 py-3 text-[13.5px] leading-6 ring-1 ring-border outline-none focus:ring-ring/50",
              streaming && "caret-transparent"
            )}
          />
          {streaming && (
            <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-card px-2 py-0.5 text-[11px] shadow-sm ring-1 ring-border">
              <span className="size-1.5 animate-pulse rounded-full bg-ai" />
              <span className="text-ai font-medium">生成中</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 py-3">
        {streaming ? (
          <Button size="sm" variant="outline" onClick={() => abort.current?.abort()}>
            <IconPlayerStopFilled />
            停止
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={() => generate(false)} variant="ai">
              <AISpark className="size-3.5" />
              {text ? "重新生成" : "AI 生成"}
            </Button>
            {text.trim() && (
              <Button size="sm" variant="outline" onClick={() => generate(true)}>
                <IconWand />
                润色当前内容
              </Button>
            )}
          </>
        )}
        <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground sm:flex">
          <Kbd>⌘</Kbd>
          <Kbd>Enter</Kbd>
          发送
        </span>
        <Button size="sm" onClick={send} disabled={sending || streaming || !text.trim() || !to.trim()}>
          <IconSend />
          {sending ? "发送中" : "发送"}
        </Button>
      </div>
    </div>
  )
}
