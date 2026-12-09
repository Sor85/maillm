"use client"

import * as React from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { IconCheck, IconLoader2, IconLock, IconShieldCheck } from "@tabler/icons-react"
import { api, fetcher } from "@/lib/fetcher"
import { PasswordInput } from "@/components/auth/password-input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Section } from "./settings-section"

const MIN_LENGTH = 8

const LEVELS = [
  { label: "太短", color: "var(--status-critical)" },
  { label: "弱", color: "var(--status-critical)" },
  { label: "一般", color: "var(--status-warning)" },
  { label: "较强", color: "var(--series-3)" },
  { label: "强", color: "var(--status-good)" },
]

/** 粗略强度：长度达标后按长度与字符种类（小写、大写、数字、符号）计分，0–4。 */
function strength(pw: string) {
  if (pw.length < MIN_LENGTH) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  return Math.min(4, Math.max(1, kinds - 1 + (pw.length >= 12 ? 1 : 0) + (pw.length >= 16 ? 1 : 0)))
}

function StrengthMeter({ value }: { value: string }) {
  if (!value) return null
  const level = strength(value)
  const { label, color } = LEVELS[level]
  return (
    <div className="flex items-center gap-2.5 pt-0.5" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="h-1 flex-1 rounded-full transition-colors duration-300"
            style={{ background: i <= Math.max(level, 1) ? color : "color-mix(in oklab, var(--foreground) 10%, transparent)" }}
          />
        ))}
      </div>
      <span className="w-8 text-right text-[11.5px] font-medium" style={{ color }}>
        {label}
      </span>
    </div>
  )
}

/** 安全：修改访问密码。密码来自 MAILLM_PASSWORD 时只展示说明，不可在界面修改。 */
export function SecuritySettings() {
  const { data } = useSWR<{ mode: "env" | "stored" | "unset" }>("/api/auth", fetcher)
  const [form, setForm] = React.useState({ current: "", next: "", confirm: "" })
  const [saving, setSaving] = React.useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const tooShort = form.next.length > 0 && form.next.length < MIN_LENGTH
  const mismatch = form.confirm.length > 0 && form.confirm !== form.next
  const valid = !!form.current && form.next.length >= MIN_LENGTH && form.confirm === form.next

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    try {
      await api("/api/settings/password", { method: "POST", json: { current: form.current, next: form.next } })
      setForm({ current: "", next: "", confirm: "" })
      toast.success("访问密码已修改", { description: "其他设备上的登录已失效，需要使用新密码重新登录" })
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="text-[13px] leading-5">
      <Section title="访问密码" description="访问本应用的所有页面与接口都需要先登录。修改密码后，其他设备上的登录会全部失效，当前浏览器保持登录。">
        {!data ? (
          <Skeleton className="h-40 w-full max-w-[420px] rounded-xl" />
        ) : data.mode === "env" ? (
          <div className="flex max-w-[560px] items-start gap-3 rounded-xl bg-muted/40 p-3.5 ring-1 ring-border/60">
            <IconLock className="mt-0.5 size-5 shrink-0 text-muted-foreground" stroke={1.8} />
            <p className="text-[12.5px] leading-5">
              当前密码由环境变量 <code className="rounded bg-muted px-1 font-mono text-[12px]">MAILLM_PASSWORD</code>{" "}
              设置，需修改环境变量并重启服务后生效，修改后已登录的会话全部失效。
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="max-w-[420px] space-y-3">
            <div className="mb-5 flex items-center gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ color: "var(--status-good)", background: "color-mix(in oklab, var(--status-good) 13%, transparent)" }}>
                <IconShieldCheck className="size-5" stroke={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium">已启用访问密码</span>
                <span className="block text-[12px] text-muted-foreground">密码以 scrypt 哈希保存，登录会话 30 天有效</span>
              </span>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">当前密码</Label>
              <PasswordInput id="pw-current" value={form.current} onChange={set("current")} autoComplete="current-password" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-next">新密码</Label>
              <PasswordInput id="pw-next" value={form.next} onChange={set("next")} autoComplete="new-password" />
              <StrengthMeter value={form.next} />
              {tooShort && <p className="text-[12px] text-destructive">新密码至少 {MIN_LENGTH} 位</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-confirm">确认新密码</Label>
              <PasswordInput id="pw-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" />
              {mismatch && <p className="text-[12px] text-destructive">两次输入的密码不一致</p>}
            </div>
            <Button type="submit" size="sm" disabled={!valid || saving}>
              {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
              修改密码
            </Button>
          </form>
        )}
      </Section>
    </div>
  )
}
