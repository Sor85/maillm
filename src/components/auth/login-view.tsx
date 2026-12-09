"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { IconLoader2, IconLock, IconShieldLock } from "@tabler/icons-react"
import useSWR from "swr"
import { motion } from "motion/react"
import { api, fetcher } from "@/lib/fetcher"
import { Logo } from "@/components/shell/logo"
import { FlowIllustration } from "@/components/dashboard/onboarding"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { PasswordInput } from "./password-input"

const MIN_LENGTH = 8

/** 只允许站内相对路径，防止 next 参数把登录后的跳转带到外部站点。 */
function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/"
}

/**
 * 登录 / 首次设置密码。mode 为 unset 时强制设置访问密码，设置成功即登录；
 * env 模式下密码来自 MAILLM_PASSWORD，界面只提供登录。
 */
export function LoginView() {
  const sp = useSearchParams()
  const { data } = useSWR<{ mode: "env" | "stored" | "unset"; authenticated: boolean }>("/api/auth", fetcher, { revalidateOnFocus: false })
  const [password, setPassword] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const setup = data?.mode === "unset"
  const tooShort = setup && password.length > 0 && password.length < MIN_LENGTH
  const mismatch = setup && confirm.length > 0 && confirm !== password

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (setup && (password.length < MIN_LENGTH || confirm !== password)) return
    setBusy(true)
    setError(null)
    try {
      await api(setup ? "/api/auth/setup" : "/api/auth/login", { method: "POST", json: { password } })
      // 整页跳转，让 proxy 与各页面以新会话重新请求数据
      window.location.replace(safeNext(sp.get("next")))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-sidebar p-6 text-[14px] leading-[1.55]">
      {/* 背景：点阵 + 两团 AI 色光斑，只做氛围，不承载信息 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
        style={{ backgroundImage: "radial-gradient(color-mix(in oklab, var(--foreground) 14%, transparent) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
      />
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-24 size-[480px] rounded-full opacity-[0.14] blur-3xl ai-glow" />
      <div aria-hidden className="pointer-events-none absolute -right-32 -bottom-48 size-[520px] rounded-full opacity-[0.1] blur-3xl ai-glow" />

      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 30 }}
        className="relative grid w-full max-w-[380px] overflow-hidden rounded-3xl bg-background shadow-[var(--panel-shadow)] ring-1 ring-border lg:max-w-[920px] lg:grid-cols-[1.15fr_1fr]"
      >
        {/* 品牌侧：宽屏显示，窄屏只保留表单 */}
        <div className="relative hidden flex-col justify-between overflow-hidden border-r bg-muted/40 p-8 lg:flex">
          <div className="flex items-center gap-2.5">
            <Logo size={30} />
            <span className="text-[15px] font-semibold tracking-tight">MailLM</span>
          </div>
          <div className="-mx-2 my-6">
            <FlowIllustration />
          </div>
          <div>
            <h2 className="text-[22px] leading-8 font-semibold tracking-tight">
              所有邮箱，<span className="text-ai">一个 AI 收件箱</span>
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-5 text-muted-foreground">邮件保存在本地，AI 负责摘要、分类、退订与回复。</p>
          </div>
        </div>

        <div className="flex flex-col justify-center p-7 lg:p-10">
          <div className="mb-6 flex flex-col items-center gap-3 text-center lg:items-start lg:text-left">
            <span className="lg:hidden">
              <Logo size={44} />
            </span>
            <span className="hidden size-11 items-center justify-center rounded-2xl bg-muted text-foreground/80 ring-1 ring-border lg:flex">
              {setup ? <IconShieldLock className="size-5" stroke={1.8} /> : <IconLock className="size-5" stroke={1.8} />}
            </span>
            <div>
              <h1 className="text-[17px] leading-6 font-semibold tracking-tight">{setup ? "设置访问密码" : "登录 MailLM"}</h1>
              <p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">
                {!data ? " " : setup ? "首次使用需设置访问密码，之后访问本应用需输入此密码。" : "输入访问密码以继续。"}
              </p>
            </div>
          </div>

          {!data ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="password">{setup ? "新密码" : "密码"}</Label>
                <PasswordInput id="password" value={password} onChange={setPassword} autoFocus autoComplete={setup ? "new-password" : "current-password"} className="h-10" />
                {tooShort && <p className="text-[12px] text-destructive">密码至少 {MIN_LENGTH} 位</p>}
              </div>
              {setup && (
                <div className="space-y-1.5">
                  <Label htmlFor="confirm">确认密码</Label>
                  <PasswordInput id="confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" className="h-10" />
                  {mismatch && <p className="text-[12px] text-destructive">两次输入的密码不一致</p>}
                </div>
              )}

              {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[12.5px] text-destructive">{error}</p>}

              <Button type="submit" className="h-10 w-full" disabled={busy || !password || (setup && (password.length < MIN_LENGTH || confirm !== password))}>
                {busy ? <IconLoader2 className="animate-spin" /> : setup ? <IconShieldLock /> : <IconLock />}
                {setup ? "设置并进入" : "登录"}
              </Button>

              <p className="text-center text-[11.5px] leading-5 text-muted-foreground lg:text-left">
                {data.mode === "env"
                  ? "密码由环境变量 MAILLM_PASSWORD 设置。"
                  : setup
                    ? "密码以 scrypt 哈希保存在本地数据库；也可通过环境变量 MAILLM_PASSWORD 指定。"
                    : "忘记密码时，可通过环境变量 MAILLM_PASSWORD 重新指定。"}
              </p>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  )
}
