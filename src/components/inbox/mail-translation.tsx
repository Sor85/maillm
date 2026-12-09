"use client"

import * as React from "react"
import { toast } from "sonner"
import { IconAlertTriangle, IconLanguage, IconRefresh } from "@tabler/icons-react"
import { useAISettings } from "@/hooks/use-data"
import { openSettings } from "@/hooks/use-settings-modal"
import { applyTranslation, MAX_TRANSLATE_CHARS, segment, type Unit } from "@/lib/translate-dom"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const NEUTRAL_BUTTON = "border-black/10 bg-white text-zinc-700 hover:bg-zinc-100"

type Status = "idle" | "loading" | "done" | "error"

type TranslateEvent =
  | { type: "start"; lang: string; cached: boolean }
  | { type: "segment"; index: number; text: string }
  | { type: "done" }
  | { type: "error"; message: string }

/**
 * 邮件翻译：在正文 iframe 内按段原地替换文字，保留原邮件的排版、样式、链接与图片。
 * 手动触发，译文逐段流式写回；服务端全部成功后缓存，再次翻译同一封邮件直接返回缓存。
 * 显示远程图片会重建正文文档，attach 重新切段后沿用已有译文。
 */
export function useMailTranslation(id: number) {
  const { data: ai } = useAISettings()
  const target = ai?.translateLanguage ?? "简体中文"
  const units = React.useRef<Unit[]>([])
  const [docVersion, setDocVersion] = React.useState(0)
  const [texts, setTexts] = React.useState<string[]>([])
  const [shown, setShown] = React.useState(false)
  const [status, setStatus] = React.useState<Status>("idle")
  const [error, setError] = React.useState<string | null>(null)
  const [lang, setLang] = React.useState<string | null>(null)
  const [total, setTotal] = React.useState(0)
  const [truncated, setTruncated] = React.useState(false)
  const abort = React.useRef<AbortController | null>(null)

  React.useEffect(() => () => abort.current?.abort(), [])

  React.useEffect(() => {
    applyTranslation(units.current, texts, shown)
  }, [texts, shown, docVersion])

  const attach = React.useCallback((doc: Document) => {
    units.current = segment(doc)
    setDocVersion((v) => v + 1)
  }, [])

  async function run(force: boolean) {
    const all = units.current
    let size = 0
    const count = all.findIndex((u) => (size += u.source.length) > MAX_TRANSLATE_CHARS)
    const segments = all.slice(0, count === -1 ? all.length : Math.max(count, 1)).map((u) => u.source)
    if (!segments.length) {
      toast.info("正文中没有可翻译的文字")
      return
    }
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setTexts([])
    setTotal(segments.length)
    setTruncated(segments.length < all.length)
    setShown(true)
    setStatus("loading")
    setError(null)
    setLang(target)
    let received = 0
    try {
      const res = await fetch(`/api/messages/${id}/translate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ segments, force }),
        signal: ctrl.signal,
      })
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null)
        const err = new Error(data?.error ?? `翻译失败（${res.status}）`)
        if (data?.code === "AI_NOT_CONFIGURED") err.name = "AINotConfigured"
        throw err
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ""
      let finished = false
      const handle = (e: TranslateEvent) => {
        if (e.type === "start") setLang(e.lang)
        else if (e.type === "segment") {
          received++
          setTexts((prev) => Object.assign([...prev], { [e.index]: e.text }))
        }
        else if (e.type === "done") finished = true
        else throw new Error(e.message)
      }
      for (;;) {
        const { value, done } = await reader.read()
        if (value) buf += value
        const lines = buf.split("\n")
        buf = done ? "" : lines.pop()!
        for (const line of lines) if (line.trim()) handle(JSON.parse(line) as TranslateEvent)
        if (done) break
      }
      if (!finished) throw new Error("翻译中断")
      setStatus("done")
    } catch (e) {
      if ((e as Error).name === "AbortError") return
      const message = (e as Error).message
      setStatus("error")
      setError(message)
      // 已返回的段继续显示译文，一段都没有时退回原文
      if (!received) setShown(false)
      toast.error("翻译失败", {
        description: message,
        action: (e as Error).name === "AINotConfigured" ? { label: "前往配置", onClick: () => openSettings("ai") } : undefined,
      })
    } finally {
      if (abort.current === ctrl) abort.current = null
    }
  }

  function toggle() {
    if (shown) setShown(false)
    else if (status === "loading" || (texts.some(Boolean) && lang === target)) setShown(true)
    else void run(false)
  }

  return {
    attach,
    shown,
    status,
    error,
    lang,
    target,
    progress: texts.filter(Boolean).length,
    total,
    truncated,
    toggle,
    /** 语言变了按新语言翻译（可命中该语言的缓存）；语言没变则跳过缓存重新请求模型 */
    retranslate: () => void run(lang === target),
    showOriginal: () => setShown(false),
  }
}

export type MailTranslation = ReturnType<typeof useMailTranslation>

/** 正文顶部的翻译状态条，只在显示译文时出现。 */
export function TranslationBar({ t }: { t: MailTranslation }) {
  if (!t.shown) return null
  const loading = t.status === "loading"
  return (
    <div className="flex items-center gap-2 border-b border-black/5 bg-zinc-50 px-4 py-2 text-[12px] leading-[1.5] text-zinc-600">
      {loading ? (
        <Spinner className="size-4 shrink-0" />
      ) : t.status === "error" ? (
        <IconAlertTriangle className="size-4 shrink-0 text-amber-600" stroke={1.8} />
      ) : (
        <IconLanguage className="size-4 shrink-0" stroke={1.8} />
      )}
      <span className="min-w-0 flex-1">
        {loading
          ? `正在翻译为${t.lang ?? t.target}（${t.progress}/${t.total}）`
          : t.status === "error"
            ? `部分翻译失败，已翻译 ${t.progress}/${t.total} 段，其余保持原文`
            : `已翻译为${t.lang}`}
        {!loading && t.truncated && " · 正文过长，后半部分保持原文"}
        {!loading && t.lang && t.lang !== t.target && ` · 当前目标语言为${t.target}`}
      </span>
      {!loading && (
        <Button size="xs" variant="outline" className={NEUTRAL_BUTTON} onClick={t.retranslate}>
          <IconRefresh />
          {t.lang && t.lang !== t.target ? `翻译为${t.target}` : "重新翻译"}
        </Button>
      )}
      <Button size="xs" variant="outline" className={NEUTRAL_BUTTON} onClick={t.showOriginal}>
        显示原文
      </Button>
    </div>
  )
}
