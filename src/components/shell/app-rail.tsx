"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { motion } from "motion/react"
import { toast } from "sonner"
import { mutate } from "swr"
import {
  IconLayoutDashboard,
  IconInbox,
  IconNews,
  IconSettings,
  IconRefresh,
  IconSun,
  IconMoon,
  IconLogout,
} from "@tabler/icons-react"
import { cn } from "cn"
import { AccountAvatar } from "@/components/mail/account-avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useAccounts } from "@/hooks/use-data"
import { useIsClient } from "@/hooks/use-client"
import { api } from "@/lib/fetcher"
import { openSettings } from "@/hooks/use-settings-modal"
import { Logo } from "./logo"

const NAV = [
  { href: "/", label: "概览", icon: IconLayoutDashboard },
  { href: "/inbox", label: "收件箱", icon: IconInbox },
  { href: "/subscriptions", label: "订阅管理", icon: IconNews },
]

function RailButton({
  label,
  active,
  children,
  ...props
}: { label: string; active?: boolean } & React.ComponentProps<"button">) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          aria-label={label}
          className={cn(
            "relative flex size-10 items-center justify-center rounded-xl text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            active && "text-sidebar-accent-foreground"
          )}
          {...props}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

export function AppRail() {
  const pathname = usePathname()
  const { data: accounts } = useAccounts()
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsClient()
  const [syncing, setSyncing] = React.useState(false)

  const anySyncing = syncing || accounts?.some((a) => a.syncing)

  async function syncNow() {
    setSyncing(true)
    try {
      const res = await api<{ ok: boolean; added: number; error: string | null }[]>("/api/sync", { method: "POST", json: {} })
      const added = res.reduce((s, r) => s + (r.added ?? 0), 0)
      const failed = res.filter((r) => !r.ok)
      if (failed.length) toast.error(`${failed.length} 个邮箱同步失败`, { description: failed[0].error ?? undefined })
      else toast.success(added ? `收到 ${added} 封新邮件` : "已是最新")
      void mutate(() => true)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {})
    // 整页跳转以清空 SWR 与路由缓存，退出后不残留已登录时的数据
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login")
  }

  return (
    <aside className="flex w-16 shrink-0 flex-col items-center gap-2 py-4">
      <Link href="/" className="mb-3" aria-label="MailLM 首页">
        <Logo size={34} />
      </Link>

      <nav className="flex flex-col items-center gap-1">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
          const Icon = item.icon
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>
                <Link
                  href={item.href}
                  aria-label={item.label}
                  className={cn(
                    "relative flex size-10 items-center justify-center rounded-xl text-sidebar-foreground/65 transition-colors hover:text-sidebar-accent-foreground",
                    active && "text-sidebar-accent-foreground"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="rail-active"
                      className="absolute inset-0 rounded-xl bg-sidebar-accent shadow-[var(--panel-shadow)]"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <Icon className="relative size-[19px]" stroke={1.75} />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          )
        })}
      </nav>

      <div className="my-2 h-px w-6 bg-sidebar-border" />

      <div className="flex flex-col items-center gap-2">
        {accounts?.map((a) => (
          <Tooltip key={a.id}>
            <TooltipTrigger asChild>
              <Link
                // 订阅管理页按账户切换订阅，其余页面进入该账户的收件箱
                href={pathname.startsWith("/subscriptions") ? `/subscriptions?account=${a.id}` : `/inbox?account=${a.id}`}
                className="relative block rounded-full transition-transform hover:scale-105"
                aria-label={a.email}
              >
                <AccountAvatar name={a.name} email={a.email} provider={a.provider} src={a.avatar} size={40} />
                {a.unread > 0 && (
                  <span className="absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-background px-1 text-[9px] font-semibold text-foreground ring-1 ring-border">
                    {a.unread > 99 ? "99+" : a.unread}
                  </span>
                )}
                {/* 右下角已被服务商徽标占用，同步错误标记放在左下角 */}
                {a.lastError && (
                  <span className="absolute bottom-0.5 left-0 size-2.5 rounded-full bg-destructive ring-2 ring-sidebar" />
                )}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">
              <div className="text-xs">
                <div className="font-medium">{a.name}</div>
                <div className="opacity-70">{a.email}</div>
                {a.lastError && <div className="mt-1 text-red-300">同步出错：{a.lastError}</div>}
              </div>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>

      <div className="mt-auto flex flex-col items-center gap-1">
        <RailButton label="立即同步全部邮箱" onClick={syncNow} disabled={syncing}>
          <IconRefresh className={cn("size-[19px]", anySyncing && "animate-spin")} stroke={1.75} />
        </RailButton>
        <RailButton
          label={mounted && resolvedTheme === "dark" ? "切换为浅色" : "切换为深色"}
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {mounted && resolvedTheme === "dark" ? (
            <IconSun className="size-[19px]" stroke={1.75} />
          ) : (
            <IconMoon className="size-[19px]" stroke={1.75} />
          )}
        </RailButton>
        {/* 设置以模态窗口打开，与同步、主题等操作放在一组，不与上方页面导航混排 */}
        <RailButton label="设置" onClick={() => openSettings()}>
          <IconSettings className="size-[19px]" stroke={1.75} />
        </RailButton>
        <RailButton label="退出登录" onClick={logout}>
          <IconLogout className="size-[19px]" stroke={1.75} />
        </RailButton>
      </div>
    </aside>
  )
}
