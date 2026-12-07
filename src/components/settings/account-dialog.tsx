"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import {
  IconAlertCircle,
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconDeviceDesktop,
  IconInbox,
  IconLoader2,
  IconMail,
  IconPlugConnected,
  IconSend,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { CUSTOM_PRESET, MAIL_PRESETS, presetById, presetFor, type MailPreset } from "@/lib/mail/presets"
import { connectionHint, type ConnectionHint } from "@/lib/mail/hints"
import { api } from "@/lib/fetcher"
import type { AccountSummary, Serialized } from "@/hooks/use-data"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

type Form = {
  name: string
  email: string
  username: string
  password: string
  provider: string
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
}

type Check = { imap: string | null; smtp: string | null }
type Phase = "idle" | "testing" | "ok" | "fail"

function fromPreset(p: MailPreset, prev?: Partial<Form>): Form {
  return {
    name: prev?.name ?? "",
    email: prev?.email ?? "",
    username: prev?.username ?? "",
    password: prev?.password ?? "",
    provider: p.id,
    imapHost: p.imap.host,
    imapPort: p.imap.port,
    imapSecure: p.imap.secure,
    smtpHost: p.smtp.host,
    smtpPort: p.smtp.port,
    smtpSecure: p.smtp.secure,
  }
}

// 服务商原版 logo，存放在 public/provider-logos；网易 163 与 126 共用同一标志
const PROVIDER_LOGOS: Record<string, { src: string; full?: boolean }> = {
  gmail: { src: "/provider-logos/gmail.svg" },
  outlook: { src: "/provider-logos/outlook.svg" },
  qq: { src: "/provider-logos/qq.png" },
  "163": { src: "/provider-logos/netease.png" },
  "126": { src: "/provider-logos/netease.png" },
  icloud: { src: "/provider-logos/icloud.png" },
  // Yahoo 标志本身是紫色方块，铺满图标块
  yahoo: { src: "/provider-logos/yahoo.png", full: true },
  aliyun: { src: "/provider-logos/aliyun.png" },
}

/** 服务商图标：白底方块内放原版 logo，深色主题下保持白底以保证 logo 原色可辨。 */
function PresetGlyph({ preset, size = 36 }: { preset: MailPreset; size?: number }) {
  const logo = PROVIDER_LOGOS[preset.id]
  const [failed, setFailed] = React.useState(false)
  const showLogo = logo && !failed
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-inset",
        showLogo ? "bg-white ring-black/8" : "bg-muted text-muted-foreground ring-border"
      )}
      style={{ width: size, height: size }}
    >
      {showLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo.src} alt="" className={cn("object-contain", logo.full ? "size-full object-cover" : "size-[62%]")} onError={() => setFailed(true)} />
      ) : preset.id === "custom" ? (
        <IconDeviceDesktop className="size-[55%]" stroke={1.8} aria-hidden />
      ) : (
        <IconMail className="size-[55%]" stroke={1.8} aria-hidden />
      )}
    </span>
  )
}

/** 连接测试示意：本机 → IMAP（收信）/ SMTP（发信）两条链路分别显示状态，失败原因合并显示在下方。 */
function ConnectionDiagram({ phase, check, form, providerHint }: { phase: Phase; check: Check | null; form: Form; providerHint?: string }) {
  const lanes = [
    { key: "imap" as const, label: "收信 IMAP", host: `${form.imapHost || "—"}:${form.imapPort}`, icon: IconInbox },
    { key: "smtp" as const, label: "发信 SMTP", host: `${form.smtpHost || "—"}:${form.smtpPort}`, icon: IconSend },
  ]
  // 同一原因导致两条链路都失败时（如密码错误）只说明一次
  const issues: { hint: ConnectionHint; lanes: string[]; raws: { lane: string; text: string }[] }[] = []
  for (const l of lanes) {
    const raw = check?.[l.key]
    if (!raw) continue
    const hint = connectionHint(raw, providerHint)
    const same = issues.find((i) => i.hint.title === hint.title)
    const short = l.label.split(" ")[1]
    if (same) {
      same.lanes.push(short)
      same.raws.push({ lane: short, text: raw })
    } else {
      issues.push({ hint, lanes: [short], raws: [{ lane: short, text: raw }] })
    }
  }
  return (
    <div className="overflow-hidden rounded-xl bg-muted/50">
      <div className="space-y-2 p-3">
        {lanes.map((l) => {
          const err = check?.[l.key]
          const state = phase === "testing" ? "testing" : !check ? "idle" : err ? "fail" : "ok"
          const color = state === "ok" ? "var(--status-good)" : state === "fail" ? "var(--status-critical)" : "var(--muted-foreground)"
          const Icon = l.icon
          return (
            <div key={l.key} className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-card ring-1 ring-border">
                <IconPlugConnected className="size-3.5 text-muted-foreground" />
              </span>
              <div className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-border">
                {state === "testing" && (
                  <motion.span
                    className="absolute inset-y-0 w-1/3 rounded-full bg-ai"
                    initial={{ x: "-100%" }}
                    animate={{ x: "300%" }}
                    transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
                {(state === "ok" || state === "fail") && (
                  <motion.span className="absolute inset-0" style={{ background: color, transformOrigin: "left" }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} />
                )}
              </div>
              <span className="flex size-7 items-center justify-center rounded-lg" style={{ color, background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
                {state === "testing" ? (
                  <IconLoader2 className="size-3.5 animate-spin" />
                ) : state === "ok" ? (
                  <IconCheck className="size-3.5" stroke={2.5} />
                ) : state === "fail" ? (
                  <IconX className="size-3.5" stroke={2.5} />
                ) : (
                  <Icon className="size-3.5" />
                )}
              </span>
              <div className="w-[150px] min-w-0">
                <div className="flex items-center gap-1.5 text-[12px] font-medium">
                  {l.label}
                  {err && <span className="text-[11px] font-normal text-[var(--status-critical)]">{connectionHint(err).label}</span>}
                </div>
                <div className="truncate font-mono text-[10.5px] text-muted-foreground">{l.host}</div>
              </div>
            </div>
          )
        })}
      </div>
      {issues.map((i) => (
        <ConnectionIssue key={i.hint.title} hint={i.hint} lanes={i.lanes} raws={i.raws} />
      ))}
    </div>
  )
}

/** 一条失败原因：中文说明 + 处理建议，服务器原文默认收起。 */
function ConnectionIssue({ hint, lanes, raws }: { hint: ConnectionHint; lanes: string[]; raws: { lane: string; text: string }[] }) {
  const [open, setOpen] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const rawText = raws.map((r) => (raws.length > 1 ? `[${r.lane}] ${r.text}` : r.text)).join("\n")
  async function copy() {
    await navigator.clipboard.writeText(rawText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="border-t border-[color-mix(in_oklab,var(--status-critical)_18%,transparent)] bg-[color-mix(in_oklab,var(--status-critical)_6%,transparent)] px-3 py-2.5">
      <div className="flex items-start gap-2">
        <IconAlertCircle className="mt-px size-4 shrink-0 text-[var(--status-critical)]" />
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] leading-[18px] font-medium">
            {hint.title}
            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">{lanes.join(" / ")}</span>
          </div>
          <p className="mt-0.5 text-[12px] leading-[18px] text-muted-foreground">{hint.fix}</p>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-1.5 inline-flex items-center gap-0.5 text-[11.5px] text-muted-foreground hover:text-foreground"
            aria-expanded={open}
          >
            <IconChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
            服务器返回信息
          </button>
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="relative mt-1.5 rounded-lg bg-card px-2.5 py-2 pr-9 font-mono text-[10.5px] leading-4 break-all whitespace-pre-wrap text-muted-foreground ring-1 ring-border">
                  {rawText}
                  <Button type="button" variant="ghost" size="icon-xs" onClick={copy} className="absolute top-1 right-1" aria-label="复制服务器返回信息">
                    {copied ? <IconCheck className="text-[var(--status-good)]" /> : <IconCopy />}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function NumField({ id, value, onChange }: { id: string; value: number; onChange: (n: number) => void }) {
  return <Input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)} className="w-20" />
}

export function AccountDialog({
  open,
  onOpenChange,
  account,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account?: Serialized<AccountSummary> | null
  onSaved: () => void
}) {
  // 每次打开由父组件更换 key 重新挂载，初始状态直接取自 props
  const editing = !!account
  const [step, setStep] = React.useState<"pick" | "form">(editing ? "form" : "pick")
  const [form, setForm] = React.useState<Form>(() =>
    account
      ? {
          name: account.name,
          email: account.email,
          username: account.username === account.email ? "" : account.username,
          password: "",
          provider: account.provider,
          imapHost: account.imapHost,
          imapPort: account.imapPort,
          imapSecure: account.imapSecure,
          smtpHost: account.smtpHost,
          smtpPort: account.smtpPort,
          smtpSecure: account.smtpSecure,
        }
      : fromPreset(CUSTOM_PRESET)
  )
  const [advanced, setAdvanced] = React.useState(account?.provider === "custom")
  const [phase, setPhase] = React.useState<Phase>("idle")
  const [check, setCheck] = React.useState<Check | null>(null)
  const [saving, setSaving] = React.useState(false)

  const preset = presetById(form.provider)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setPhase("idle")
    setCheck(null)
  }

  function pick(p: MailPreset) {
    setForm((f) => fromPreset(p, f))
    setAdvanced(p.id === "custom")
    setStep("form")
  }

  function onEmail(email: string) {
    setForm((f) => {
      const next = { ...f, email }
      // 自定义模式下识别到已知域名时自动套用服务器配置
      if (!editing && f.provider === "custom") {
        const p = presetFor(email)
        if (p.id !== "custom") return fromPreset(p, next)
      }
      return next
    })
    setPhase("idle")
    setCheck(null)
  }

  const payload = { ...form, username: form.username || undefined }
  const canTest = !!form.email && !!form.password && !!form.imapHost && !!form.smtpHost

  async function test() {
    setPhase("testing")
    setCheck(null)
    try {
      const res = await api<{ ok: boolean; check: Check }>("/api/accounts/test", { method: "POST", json: payload })
      setCheck(res.check)
      setPhase(res.ok ? "ok" : "fail")
      return res.ok
    } catch (e) {
      setPhase("fail")
      toast.error((e as Error).message)
      return false
    }
  }

  async function save() {
    setSaving(true)
    try {
      if (editing) {
        const { password, ...rest } = payload
        await api(`/api/accounts/${account!.id}`, { method: "PATCH", json: password ? payload : rest })
        toast.success("邮箱设置已更新")
      } else {
        setPhase("testing")
        try {
          await api("/api/accounts", { method: "POST", json: payload })
        } catch (e) {
          const data = (e as { data?: { check?: Check } }).data
          if (data?.check) {
            setCheck(data.check)
            setPhase("fail")
            return
          }
          throw e
        }
        toast.success("邮箱已添加", { description: "正在后台同步最近的邮件，AI 会随后分析" })
      }
      onSaved()
      onOpenChange(false)
    } catch (e) {
      setPhase("idle")
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        <AnimatePresence mode="wait" initial={false}>
          {step === "pick" ? (
            <motion.div key="pick" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
              <DialogHeader className="px-5 pt-5 pb-3">
                <DialogTitle>添加邮箱</DialogTitle>
                <DialogDescription>选择邮箱服务商，服务器地址会自动填写</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-2 px-5 pb-5">
                {[...MAIL_PRESETS, CUSTOM_PRESET].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pick(p)}
                    className="group flex flex-col items-center gap-2 rounded-xl bg-muted/40 px-2 py-3.5 ring-1 ring-border/70 transition hover:-translate-y-0.5 hover:bg-card hover:shadow-[var(--panel-shadow)]"
                  >
                    <PresetGlyph preset={p} />
                    <span className="text-[12.5px] font-medium">{p.label}</span>
                  </button>
                ))}
              </div>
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
                void save()
              }}
            >
              <DialogHeader className="flex-row items-center gap-3 px-5 pt-5 pb-3">
                {!editing && (
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => setStep("pick")} aria-label="返回">
                    <IconArrowLeft />
                  </Button>
                )}
                <PresetGlyph key={preset.id} preset={preset} size={34} />
                <div className="min-w-0 text-left">
                  <DialogTitle>{editing ? `编辑 ${account!.email}` : `添加 ${preset.label}`}</DialogTitle>
                  <DialogDescription className="text-[12px]">{preset.hint ?? "填写 IMAP 与 SMTP 服务器信息"}</DialogDescription>
                </div>
              </DialogHeader>

              <div className="space-y-3 px-5 pb-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1.5">
                    <Label htmlFor="acc-email">邮箱地址</Label>
                    <Input id="acc-email" type="email" required autoFocus={!editing} value={form.email} onChange={(e) => onEmail(e.target.value)} placeholder="name@example.com" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-pass">{preset.id === "custom" ? "密码" : "授权码 / 应用密码"}</Label>
                    <Input
                      id="acc-pass"
                      type="password"
                      required={!editing}
                      value={form.password}
                      onChange={(e) => set("password", e.target.value)}
                      placeholder={editing ? "留空则不修改" : ""}
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-name">显示名称</Label>
                    <Input id="acc-name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="例如：工作邮箱" />
                  </div>
                </div>

                <button type="button" onClick={() => setAdvanced((v) => !v)} className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                  <IconChevronDown className={cn("size-3.5 transition-transform", advanced && "rotate-180")} />
                  服务器设置
                </button>

                <AnimatePresence initial={false}>
                  {advanced && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-2.5 rounded-xl bg-muted/40 p-3">
                        {(
                          [
                            ["imap", "IMAP"],
                            ["smtp", "SMTP"],
                          ] as const
                        ).map(([k, label]) => (
                          <div key={k} className="flex items-end gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <Label htmlFor={`acc-${k}-host`} className="text-[12px]">
                                {label} 服务器
                              </Label>
                              <Input id={`acc-${k}-host`} value={form[`${k}Host`]} onChange={(e) => set(`${k}Host`, e.target.value)} placeholder={`${k}.example.com`} />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor={`acc-${k}-port`} className="text-[12px]">
                                端口
                              </Label>
                              <NumField id={`acc-${k}-port`} value={form[`${k}Port`]} onChange={(n) => set(`${k}Port`, n)} />
                            </div>
                            <label className="flex h-8 items-center gap-1.5 text-[12px] text-muted-foreground">
                              <Switch size="sm" checked={form[`${k}Secure`]} onCheckedChange={(v) => set(`${k}Secure`, v)} />
                              SSL
                            </label>
                          </div>
                        ))}
                        <div className="space-y-1">
                          <Label htmlFor="acc-user" className="text-[12px]">
                            登录用户名
                          </Label>
                          <Input id="acc-user" value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="默认与邮箱地址相同" />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {(phase !== "idle" || check) && <ConnectionDiagram phase={phase} check={check} form={form} providerHint={preset.hint} />}
              </div>

              <div className="flex items-center gap-2 border-t bg-muted/40 px-5 py-3">
                <span className="mr-auto text-[11.5px] text-muted-foreground">密码经 AES-256-GCM 加密后存储在本地</span>
                <Button type="button" variant="outline" size="sm" onClick={test} disabled={!canTest || phase === "testing"}>
                  测试连接
                </Button>
                <Button type="submit" size="sm" disabled={saving || !form.email || (!editing && !form.password)}>
                  {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
                  {editing ? "保存" : "连接并添加"}
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}

export { PresetGlyph }
