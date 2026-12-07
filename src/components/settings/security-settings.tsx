"use client"

import * as React from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { IconCheck, IconLoader2, IconLock } from "@tabler/icons-react"
import { api, fetcher } from "@/lib/fetcher"
import { PasswordInput } from "@/components/auth/password-input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Section } from "./settings-section"

const MIN_LENGTH = 8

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
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">当前密码</Label>
              <PasswordInput id="pw-current" value={form.current} onChange={set("current")} autoComplete="current-password" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-next">新密码</Label>
              <PasswordInput id="pw-next" value={form.next} onChange={set("next")} autoComplete="new-password" />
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
