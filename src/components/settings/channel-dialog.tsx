"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import { IconArrowLeft, IconCheck, IconCopy, IconEye, IconEyeOff, IconLoader2, IconPlugConnected } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { CHANNEL_GROUPS, CHANNEL_TYPES, channelDef, fieldActive, type ChannelField, type ChannelGroup, type ChannelType, type ChannelTypeDef } from "@/lib/automation/channel-types"
import type { ChannelView } from "@/hooks/use-data"
import { Button } from "@/components/ui/button"
import { AutoHeight } from "@/components/ui/auto-height"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ChannelGlyph, OptionChip } from "./automation-parts"

/** Webhook 请求体预设：常见平台的入站格式。 */
const WEBHOOK_PRESETS: { label: string; body: string; hint: string }[] = [
  { label: "完整事件 JSON", body: "", hint: "适合 n8n、Make、Zapier 等自动化平台，直接使用全部字段" },
  {
    label: "Discord",
    body: '{"content": "**{{subject}}**\\n来自 {{source}}\\n{{summary}}\\n{{link}}"}',
    hint: "Discord 频道的 Webhook 地址",
  },
  {
    label: "Slack",
    body: '{"text": "*{{subject}}*\\n来自 {{source}}\\n{{summary}}\\n{{link}}"}',
    hint: "Slack Incoming Webhook 地址",
  },
  {
    label: "OpenAI 兼容对话",
    body: '{"model": "your-model", "messages": [{"role": "user", "content": "收到一封新邮件，请处理：\\n主题：{{subject}}\\n发件人：{{from}}\\n摘要：{{summary}}\\n正文：{{body}}"}]}',
    hint: "唤醒提供 /v1/chat/completions 接口的 bot 或 Agent 服务，请求头中填写 Authorization",
  },
]

const INTERACTIVE_HINTS: Partial<Record<ChannelType, string>> = {
  telegram: "MailLM 以长轮询接收消息，无需公网地址。可在对话中查询、追问邮件，起草的回复确认后才会发送。",
  qqbot: "网关在通道启用时始终连接，用于绑定与补发通知；开启后绑定的用户可在单聊或群聊 @ 机器人查询、追问邮件，起草的回复确认后才会发送。",
  onebot: "在 OneBot 实现中添加 HTTP 上报（HTTP POST / HTTP Client），地址填下方回调地址，并配置 Access Token 或上报签名密钥。",
}

type Values = Record<string, string>

function initialValues(def: ChannelTypeDef | undefined, channel: ChannelView | null): Values {
  const v: Values = { ...def?.defaults }
  for (const f of def?.fields ?? []) if (!f.secret) v[f.key] = channel?.config[f.key] ?? def?.defaults?.[f.key] ?? ""
  // 新建 QQ 官方机器人时预填随机绑定口令
  if (!channel && def?.type === "qqbot") v.bindCode = `mail-${Math.random().toString(36).slice(2, 8)}`
  return v
}

export function ChannelDialog({
  open,
  channel,
  publicURL,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  channel: ChannelView | null
  publicURL: string
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [type, setType] = React.useState<string | null>(channel?.type ?? null)
  const def = type ? channelDef(type) : undefined
  const [saved, setSaved] = React.useState<ChannelView | null>(channel)
  const [name, setName] = React.useState(channel?.name ?? "")
  const [values, setValues] = React.useState<Values>(() => initialValues(def, channel))
  // secret 字段：undefined 保持原值，"" 未填写，null 清除
  const [secrets, setSecrets] = React.useState<Record<string, string | null>>({})
  const [interactive, setInteractive] = React.useState(channel?.interactive ?? false)
  const [busy, setBusy] = React.useState<null | "save" | "test">(null)
  const [result, setResult] = React.useState<{ ok: boolean; detail: string } | null>(null)

  function pick(d: ChannelTypeDef) {
    setType(d.type)
    setName(d.label)
    setValues(initialValues(d, null))
    setSecrets({})
    setInteractive(false)
    setResult(null)
  }

  const merged = { ...values }
  const missing = def?.fields.find((f) => {
    if (!f.required || !fieldActive(f, merged)) return false
    if (f.secret) return !secrets[f.key] && !saved?.secrets[f.key]
    return !values[f.key]?.trim()
  })

  async function save(close: boolean) {
    if (!def) return null
    setBusy("save")
    try {
      const config: Record<string, string | null> = { ...values }
      for (const f of def.fields) if (f.secret) config[f.key] = secrets[f.key] === undefined ? "" : secrets[f.key]
      const body = { name: name.trim() || def.label, interactive, config }
      const row = await api<ChannelView>(saved ? `/api/channels/${saved.id}` : "/api/channels", {
        method: saved ? "PATCH" : "POST",
        json: saved ? body : { ...body, type: def.type },
      })
      setSaved(row)
      setSecrets({})
      onSaved()
      if (close) {
        toast.success(saved ? "通道已保存" : `已添加通道「${row.name}」`)
        onOpenChange(false)
      }
      return row
    } catch (e) {
      toast.error((e as Error).message)
      return null
    } finally {
      setBusy(null)
    }
  }

  async function test() {
    const row = await save(false)
    if (!row) return
    setBusy("test")
    setResult(null)
    try {
      setResult(await api<{ ok: boolean; detail: string }>(`/api/channels/${row.id}/test`, { method: "POST", json: {} }))
      onSaved()
    } catch (e) {
      setResult({ ok: false, detail: (e as Error).message })
    } finally {
      setBusy(null)
    }
  }

  const origin = publicURL || (typeof window !== "undefined" ? window.location.origin : "")
  const callback = saved ? `${origin}/api/onebot/${saved.id}` : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 text-[14px] leading-[1.55] sm:max-w-[560px]">
        <AutoHeight>
          <AnimatePresence mode="wait" initial={false}>
            {!def ? (
              <motion.div key="pick" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
                <DialogHeader className="px-5 pt-5 pb-3">
                  <DialogTitle>添加通道</DialogTitle>
                  <DialogDescription>通道是规则命中后发送消息的目标，也可作为 bot 接收消息</DialogDescription>
                </DialogHeader>
                <ScrollArea viewportClassName="max-h-[min(760px,calc(100dvh-10rem))]">
                  <div className="space-y-4 px-5 pb-5">
                    {(Object.keys(CHANNEL_GROUPS) as ChannelGroup[]).map((g) => (
                      <div key={g} className="space-y-2">
                        <div className="text-[12px] font-medium text-muted-foreground">{CHANNEL_GROUPS[g]}</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {CHANNEL_TYPES.filter((d) => d.group === g).map((d) => (
                            <button
                              key={d.type}
                              type="button"
                              onClick={() => pick(d)}
                              className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3 text-left ring-1 ring-border/70 transition hover:bg-card hover:shadow-[var(--panel-shadow)]"
                            >
                              <ChannelGlyph type={d.type} />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-medium">{d.label}</span>
                                <span className="line-clamp-2 block text-[11.5px] leading-[17px] text-muted-foreground">{d.description}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.16 }}
                onSubmit={(e) => {
                  e.preventDefault()
                  void save(true)
                }}
              >
                <DialogHeader className="flex-row items-center gap-3 px-5 pt-5 pb-3">
                  {!channel && !saved && (
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => setType(null)} aria-label="返回">
                      <IconArrowLeft />
                    </Button>
                  )}
                  <ChannelGlyph type={def.type} className="size-[34px]" />
                  <div className="min-w-0 text-left">
                    <DialogTitle>{saved ? `编辑 ${saved.name}` : `添加 ${def.label}`}</DialogTitle>
                    <DialogDescription className="line-clamp-2 text-[12px]">{def.description}</DialogDescription>
                  </div>
                </DialogHeader>

                <ScrollArea viewportClassName="max-h-[min(680px,calc(100dvh-14rem))]">
                  <div className="space-y-3 px-5 pb-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="ch-name">名称</Label>
                      <Input id="ch-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
                    </div>

                    {def.type === "webhook" && (
                      <div className="space-y-1.5">
                        <Label>请求体预设</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {WEBHOOK_PRESETS.map((p) => (
                            <OptionChip key={p.label} active={(values.body ?? "") === p.body} onClick={() => setValues((v) => ({ ...v, body: p.body }))}>
                              {p.label}
                            </OptionChip>
                          ))}
                        </div>
                        <p className="text-[11.5px] text-muted-foreground">{WEBHOOK_PRESETS.find((p) => p.body === (values.body ?? ""))?.hint ?? "自定义请求体"}</p>
                      </div>
                    )}

                    {def.fields
                      .filter((f) => fieldActive(f, merged))
                      .map((f) => (
                        <FieldInput
                          key={f.key}
                          field={f}
                          value={f.secret ? secrets[f.key] : values[f.key]}
                          stored={!!saved?.secrets[f.key]}
                          onChange={(v) => (f.secret ? setSecrets((s) => ({ ...s, [f.key]: v })) : setValues((s) => ({ ...s, [f.key]: v ?? "" })))}
                        />
                      ))}

                    {def.interactive && (
                      <div className="space-y-2.5 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60">
                        <label className="flex items-start gap-3">
                          <span className="flex-1">
                            <span className="block text-[13px] font-medium">作为 bot 交互</span>
                            <span className="block text-[12px] leading-[18px] text-muted-foreground">
                              {INTERACTIVE_HINTS[def.type]}
                            </span>
                          </span>
                          <Switch checked={interactive} onCheckedChange={setInteractive} />
                        </label>
                        {def.type === "onebot" && interactive && (
                          <div className="space-y-1">
                            <div className="text-[12px] text-muted-foreground">回调地址</div>
                            {callback ? (
                              <div className="flex items-center gap-1.5">
                                <code className="min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1 font-mono text-[12px] ring-1 ring-border">{callback}</code>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="复制回调地址"
                                  onClick={() => void navigator.clipboard.writeText(callback).then(() => toast.success("已复制回调地址"))}
                                >
                                  <IconCopy />
                                </Button>
                              </div>
                            ) : (
                              <p className="text-[12px] text-muted-foreground">保存后生成回调地址</p>
                            )}
                            <p className="text-[11.5px] text-muted-foreground">OneBot 实现需能访问该地址；未设置 Access Token 和上报签名密钥时，回调请求一律拒绝。</p>
                          </div>
                        )}
                      </div>
                    )}

                    {result && (
                      <div
                        className={cn(
                          "flex items-start gap-2 rounded-lg px-3 py-2 text-[12px] ring-1",
                          result.ok ? "bg-[var(--status-good)]/8 text-[var(--status-good)] ring-[var(--status-good)]/30" : "bg-destructive/5 text-destructive ring-destructive/30"
                        )}
                      >
                        {result.ok ? <IconCheck className="mt-0.5 size-3.5 shrink-0" /> : <IconPlugConnected className="mt-0.5 size-3.5 shrink-0" />}
                        <span className="min-w-0 break-words">{result.ok ? `测试消息已发送 · ${result.detail}` : result.detail}</span>
                      </div>
                    )}
                  </div>
                </ScrollArea>

                <div className="flex items-center gap-2 border-t bg-muted/40 px-5 py-3">
                  <span className="mr-auto min-w-0 truncate text-[11.5px] text-muted-foreground">{missing ? `请填写「${missing.label}」` : "配置经 AES-256-GCM 加密后存储在本地"}</span>
                  <Button type="button" variant="outline" size="sm" onClick={test} disabled={!!busy || !!missing}>
                    {busy === "test" ? <IconLoader2 className="animate-spin" /> : <IconPlugConnected />}
                    发送测试
                  </Button>
                  <Button type="submit" size="sm" disabled={!!busy || !!missing}>
                    {busy === "save" ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
                    保存
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </AutoHeight>
      </DialogContent>
    </Dialog>
  )
}

function FieldInput({ field: f, value, stored, onChange }: { field: ChannelField; value: string | null | undefined; stored: boolean; onChange: (v: string | null) => void }) {
  const [show, setShow] = React.useState(false)
  const id = `ch-${f.key}`
  const placeholder = f.secret && stored && value !== null ? "已保存（留空不修改）" : f.placeholder
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {f.label}
        {!f.required && <span className="font-normal text-muted-foreground">（可选）</span>}
      </Label>
      {f.kind === "select" ? (
        <div className="flex flex-wrap gap-1.5">
          {f.options!.map((o) => (
            <OptionChip key={o.value} active={value === o.value} onClick={() => onChange(o.value)}>
              {o.label}
            </OptionChip>
          ))}
        </div>
      ) : f.kind === "textarea" ? (
        <Textarea id={id} rows={4} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false} className="min-h-20 font-mono text-[12px]" />
      ) : (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              id={id}
              type={f.secret && !show ? "password" : "text"}
              value={value ?? ""}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              autoComplete="off"
              spellCheck={false}
              className={cn("font-mono text-[12.5px]", f.secret && "pr-9")}
            />
            {f.secret && (
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground" aria-label={show ? "隐藏" : "显示"}>
                {show ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
              </button>
            )}
          </div>
          {f.secret && stored && !f.required && value !== null && (
            <Button type="button" variant="ghost" size="sm" className="h-8 text-destructive" onClick={() => onChange(null)}>
              清除
            </Button>
          )}
        </div>
      )}
      {f.secret && value === null ? <p className="text-[11.5px] text-muted-foreground">保存后清除</p> : f.hint && <p className="text-[11.5px] text-muted-foreground">{f.hint}</p>}
    </div>
  )
}
