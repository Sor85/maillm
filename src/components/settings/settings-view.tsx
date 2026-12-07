"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { motion } from "motion/react"
import { toast } from "sonner"
import { mutate as globalMutate } from "swr"
import {
  IconAlertTriangle,
  IconCategory,
  IconDots,
  IconInfoCircle,
  IconLock,
  IconMail,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconShieldLock,
  IconSparkles,
  IconTrash,
} from "@tabler/icons-react"
import { cn } from "cn"
import { presetById } from "@/lib/mail/presets"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { useAccounts, useAISettings, type AccountSummary, type Serialized } from "@/hooks/use-data"
import { Ring } from "@/components/mail/indicators"
import { PageHeader } from "@/components/shell/page-header"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ActivePill } from "@/components/ui/active-pill"
import { AccountDialog, PresetGlyph } from "./account-dialog"
import { AISettingsForm } from "./ai-settings"
import { ReadingSettings } from "./reading-settings"
import { AboutSettings } from "./about-settings"
import { CategorySettings } from "./category-settings"
import { SecuritySettings } from "./security-settings"

type Account = Serialized<AccountSummary>

function AccountCard({
  a,
  onEdit,
  onDelete,
  onSync,
  syncing,
}: {
  a: Account
  onEdit: () => void
  onDelete: () => void
  onSync: () => void
  syncing: boolean
}) {
  const color = `var(--series-${(a.color % 8) + 1})`
  const preset = presetById(a.provider)
  const busy = syncing || a.syncing
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="panel relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <div className="flex items-start gap-3 p-4 pt-5">
        <PresetGlyph key={preset.id} preset={preset} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{a.name || a.email}</div>
          <div className="truncate text-[12px] text-muted-foreground">{a.email}</div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="更多操作">
              <IconDots />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onSync}>
              <IconRefresh />
              立即同步
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit}>
              <IconPencil />
              编辑
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <IconTrash />
              移除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-center gap-4 px-4 pb-4">
        <Ring value={a.total ? (a.total - a.unread) / a.total : 0} size={52} stroke={5} color={color}>
          <span className="text-[11px] font-semibold tabular-nums">{a.total ? Math.round(((a.total - a.unread) / a.total) * 100) : 0}%</span>
        </Ring>
        <div className="grid flex-1 grid-cols-2 gap-2">
          <div>
            <div className="text-[18px] leading-6 font-semibold tabular-nums">{a.total}</div>
            <div className="text-[11px] text-muted-foreground">封邮件</div>
          </div>
          <div>
            <div className="text-[18px] leading-6 font-semibold tabular-nums">{a.unread}</div>
            <div className="text-[11px] text-muted-foreground">未读</div>
          </div>
        </div>
      </div>

      <div className={cn("flex items-center gap-2 border-t px-4 py-2.5 text-[11.5px]", a.lastError ? "bg-destructive/5" : "bg-muted/30")}>
        {a.lastError ? (
          <>
            <IconAlertTriangle className="size-3.5 shrink-0 text-destructive" />
            <span className="min-w-0 flex-1 truncate text-destructive" title={a.lastError}>
              {a.lastError}
            </span>
          </>
        ) : (
          <>
            <span className={cn("size-1.5 rounded-full", busy ? "animate-pulse bg-[var(--ai)]" : "bg-[var(--status-good)]")} />
            <span className="flex-1 text-muted-foreground">{busy ? "同步中…" : a.lastSyncAt ? `${ago(a.lastSyncAt)}同步` : "等待首次同步"}</span>
          </>
        )}
        <span className="font-mono text-[10.5px] text-muted-foreground">{a.imapHost}</span>
      </div>
    </motion.div>
  )
}

type Tab = "accounts" | "ai" | "categories" | "reading" | "security" | "about"
const TABS: Tab[] = ["accounts", "ai", "categories", "reading", "security", "about"]

export function SettingsView() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const raw = sp.get("tab")
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : "accounts"
  const { data: accounts, mutate } = useAccounts()
  const { data: ai } = useAISettings()
  const [dialog, setDialog] = React.useState<{ open: boolean; account: Account | null; key: number }>({ open: sp.get("add") === "1", account: null, key: 0 })
  const openDialog = (account: Account | null) => setDialog((d) => ({ open: true, account, key: d.key + 1 }))
  const [removing, setRemoving] = React.useState<Account | null>(null)
  const [syncing, setSyncing] = React.useState<number | null>(null)
  const [actionsSlot, setActionsSlot] = React.useState<HTMLDivElement | null>(null)

  function setTab(t: Tab) {
    router.replace(t === "accounts" ? pathname : `${pathname}?tab=${t}`, { scroll: false })
  }

  async function sync(a: Account) {
    setSyncing(a.id)
    try {
      const [r] = await api<{ added: number }[]>("/api/sync", { method: "POST", json: { accountId: a.id } })
      toast.success(r?.added ? `${a.email} 收到 ${r.added} 封新邮件` : `${a.email} 已是最新`)
      void globalMutate(() => true)
    } catch (e) {
      toast.error(`${a.email} 同步失败`, { description: (e as Error).message })
      void mutate()
    } finally {
      setSyncing(null)
    }
  }

  async function remove() {
    if (!removing) return
    try {
      await api(`/api/accounts/${removing.id}`, { method: "DELETE" })
      toast.success(`已移除 ${removing.email}`, { description: "本地缓存的邮件已一并删除，服务器上的邮件不受影响" })
      void globalMutate(() => true)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setRemoving(null)
    }
  }

  const tabs = [
    { id: "accounts" as const, label: "邮箱账户", icon: IconMail, badge: accounts?.length },
    { id: "ai" as const, label: "AI 服务", icon: IconSparkles, dot: ai && !ai.configured },
    { id: "categories" as const, label: "分类", icon: IconCategory },
    { id: "reading" as const, label: "阅读与隐私", icon: IconShieldLock },
    { id: "security" as const, label: "安全", icon: IconLock },
    { id: "about" as const, label: "关于", icon: IconInfoCircle },
  ]

  return (
    <>
      <PageHeader
        title="设置"
        description="管理邮箱连接、AI 模型、分类、隐私与访问密码"
        icon={<IconSettings className="size-[18px]" stroke={1.75} />}
        actions={<div ref={setActionsSlot} className="flex items-center gap-2" />}
      />
      {/* 宽屏左侧竖向导航、右侧内容；窄屏导航收为顶部横向一行 */}
      <div className="flex min-h-0 flex-1 flex-col border-t md:flex-row">
        <nav aria-label="设置分类" className="flex shrink-0 flex-wrap gap-1 border-b px-4 py-2 md:w-[208px] md:flex-col md:flex-nowrap md:border-r md:border-b-0 md:bg-muted/30 md:px-3 md:py-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={cn(
                "relative flex h-8 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] whitespace-nowrap text-foreground/75 transition-colors hover:text-foreground",
                tab === t.id && "font-medium text-foreground"
              )}
            >
              {tab === t.id && (
                <ActivePill
                  layoutId="settings-tab"
                  dep={tab}
                  className="absolute inset-0 rounded-lg bg-card shadow-[var(--panel-shadow)] ring-1 ring-border"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <span className="relative flex min-w-0 flex-1 items-center gap-2.5">
                <t.icon className="size-4 shrink-0 text-muted-foreground" stroke={1.8} />
                {t.label}
                {t.badge ? <span className="ml-auto rounded-full bg-muted px-1.5 text-[11px] tabular-nums">{t.badge}</span> : null}
                {t.dot && <span className="ml-auto size-1.5 rounded-full bg-[var(--status-warning)]" />}
              </span>
            </button>
          ))}
        </nav>

        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <div className="max-w-[1080px] px-8">
            {tab === "accounts" ? (
              <div className="py-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {!accounts
                    ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[190px] rounded-2xl" />)
                    : accounts.map((a) => (
                        <AccountCard
                          key={a.id}
                          a={a}
                          syncing={syncing === a.id}
                          onSync={() => sync(a)}
                          onEdit={() => openDialog(a)}
                          onDelete={() => setRemoving(a)}
                        />
                      ))}
                  <button
                    type="button"
                    onClick={() => openDialog(null)}
                    className="group flex min-h-[190px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed text-muted-foreground transition hover:border-primary/40 hover:bg-accent/40 hover:text-foreground"
                  >
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-muted transition group-hover:scale-105 group-hover:bg-primary group-hover:text-primary-foreground">
                      <IconPlus className="size-5" />
                    </span>
                    <span className="text-[13px] font-medium">添加邮箱</span>
                    <span className="text-[11.5px]">Gmail · Outlook · QQ · 网易 · iCloud · IMAP</span>
                  </button>
                </div>
                <p className="mt-5 text-[12px] leading-5 text-muted-foreground">
                  首次添加会同步收件箱最近的邮件，之后每 5 分钟自动增量同步（环境变量 MAILLM_SYNC_INTERVAL_MINUTES 可调整）。已读、标记状态会回写到邮件服务器。
                </p>
              </div>
            ) : tab === "ai" ? (
              <AISettingsForm actionsSlot={actionsSlot} />
            ) : tab === "categories" ? (
              <CategorySettings />
            ) : tab === "reading" ? (
              <ReadingSettings />
            ) : tab === "security" ? (
              <SecuritySettings />
            ) : (
              <AboutSettings />
            )}
          </div>
        </ScrollArea>
      </div>

      <AccountDialog
        key={dialog.key}
        open={dialog.open}
        account={dialog.account}
        onOpenChange={(open) => {
          setDialog((d) => ({ ...d, open }))
          if (!open && sp.get("add")) router.replace(pathname, { scroll: false })
        }}
        onSaved={() => void globalMutate(() => true)}
      />

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>移除 {removing?.email}？</AlertDialogTitle>
            <AlertDialogDescription>本地缓存的 {removing?.total ?? 0} 封邮件、AI 分析结果和退订记录会被删除。邮件服务器上的邮件不受影响。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              移除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
