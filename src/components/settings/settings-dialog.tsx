"use client"

import * as React from "react"
import { motion } from "motion/react"
import { toast } from "sonner"
import { mutate as globalMutate } from "swr"
import {
  IconAlertTriangle,
  IconBolt,
  IconCategory,
  IconDots,
  IconInfoCircle,
  IconLock,
  IconMail,
  IconPalette,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconShieldLock,
  IconSparkles,
  IconTrash,
  IconX,
} from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { useAccounts, useAISettings, type AccountSummary, type Serialized } from "@/hooks/use-data"
import { Ring } from "@/components/mail/indicators"
import { AccountAvatar } from "@/components/mail/account-avatar"
import { clearSettingsAdd, closeSettings, setSettingsTab, useSettingsModal, type SettingsTab } from "@/hooks/use-settings-modal"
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
import { ActivePill, LayoutReady } from "@/components/ui/active-pill"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { AccountDialog } from "./account-dialog"
import { AISettingsForm } from "./ai-settings"
import { ReadingSettings } from "./reading-settings"
import { intervalText } from "./account-sync-fields"
import { AppearanceSettings } from "./appearance-settings"
import { AboutSettings } from "./about-settings"
import { AutomationSettings } from "./automation-settings"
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
  const busy = syncing || a.syncing
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="panel relative flex flex-col overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <div className="flex items-start gap-3 p-4 pt-5">
        <AccountAvatar name={a.name} email={a.email} provider={a.provider} src={a.avatar} size={40} />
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

      <div className={cn("mt-auto flex items-center gap-2 border-t px-4 py-2.5 text-[11.5px]", a.lastError ? "bg-destructive/5" : "bg-muted/30")}>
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
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {busy ? "同步中…" : a.lastSyncAt ? `${ago(a.lastSyncAt)}同步` : "等待首次同步"} · {intervalText(a.sync.intervalMinutes)}
            </span>
          </>
        )}
        <span className="font-mono text-[10.5px] text-muted-foreground">{a.imapHost}</span>
      </div>
    </motion.div>
  )
}

/**
 * 设置模态窗口：挂在应用外壳上，由地址参数 settings=<页签> 控制开关（见 use-settings-modal）。
 * 关闭动画期间沿用最后一个页签，避免内容在淡出时消失。
 */
export function SettingsDialog() {
  const { tab, add } = useSettingsModal()
  const [shown, setShown] = React.useState(tab)
  if (tab && tab !== shown) setShown(tab)
  const content = React.useRef<HTMLDivElement>(null)

  return (
    <Dialog open={!!tab} onOpenChange={(open) => !open && closeSettings()}>
      <DialogContent
        ref={content}
        showCloseButton={false}
        // 打开时把焦点放在窗口本身而不是第一个按钮（右上角关闭），避免关闭按钮一打开就带焦点环；Tab 键仍从窗口内开始
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          content.current?.focus()
        }}
        // 点击右下角通知（关闭、操作按钮）不算点到窗口外
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest?.("[data-sonner-toaster]")) e.preventDefault()
        }}
        className="flex h-[min(780px,calc(100dvh-3rem))] w-[min(1120px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl bg-background p-0 text-[14px] leading-[1.55] sm:max-w-none"
      >
        {shown && (
          <LayoutReady>
            <SettingsPanel tab={shown} add={add} />
          </LayoutReady>
        )}
      </DialogContent>
    </Dialog>
  )
}

function SettingsPanel({ tab, add }: { tab: SettingsTab; add: boolean }) {
  const { data: accounts, mutate } = useAccounts()
  const { data: ai } = useAISettings()
  const [dialog, setDialog] = React.useState<{ open: boolean; account: Account | null; key: number }>({ open: add, account: null, key: 0 })
  const openDialog = (account: Account | null) => setDialog((d) => ({ open: true, account, key: d.key + 1 }))
  const [removing, setRemoving] = React.useState<Account | null>(null)
  const [syncing, setSyncing] = React.useState<number | null>(null)
  const [actionsSlot, setActionsSlot] = React.useState<HTMLDivElement | null>(null)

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
    { id: "automation" as const, label: "自动化", icon: IconBolt },
    { id: "reading" as const, label: "阅读与隐私", icon: IconShieldLock },
    { id: "appearance" as const, label: "外观", icon: IconPalette },
    { id: "security" as const, label: "安全", icon: IconLock },
    { id: "about" as const, label: "关于", icon: IconInfoCircle },
  ]

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 py-3.5 pr-3.5 pl-5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-muted text-foreground/80 ring-1 ring-border">
          <IconSettings className="size-[18px]" stroke={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-[17px] leading-6 font-semibold tracking-tight">设置</DialogTitle>
          <DialogDescription className="truncate text-[12.5px] leading-5 text-muted-foreground">管理邮箱连接、AI 模型、分类、自动化、隐私与访问密码</DialogDescription>
        </div>
        <div ref={setActionsSlot} className="flex shrink-0 items-center gap-2" />
        <Button variant="ghost" size="icon-sm" aria-label="关闭设置" onClick={closeSettings}>
          <IconX />
        </Button>
      </header>
      {/* 宽屏左侧竖向导航、右侧内容；窄屏导航收为顶部横向一行 */}
      <div className="flex min-h-0 flex-1 flex-col border-t md:flex-row">
        <nav aria-label="设置分类" className="flex shrink-0 flex-wrap gap-1 border-b px-4 py-2 md:w-[208px] md:flex-col md:flex-nowrap md:border-r md:border-b-0 md:bg-muted/30 md:px-3 md:py-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSettingsTab(t.id)}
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
          <div className="px-8">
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
                  首次添加会同步收件箱最近的邮件，之后按各邮箱的同步设置自动增量同步，可在添加或编辑邮箱时调整间隔与数量。已读、标记状态会回写到邮件服务器。
                </p>
              </div>
            ) : tab === "ai" ? (
              <AISettingsForm actionsSlot={actionsSlot} />
            ) : tab === "categories" ? (
              <CategorySettings />
            ) : tab === "automation" ? (
              <AutomationSettings />
            ) : tab === "reading" ? (
              <ReadingSettings />
            ) : tab === "appearance" ? (
              <AppearanceSettings />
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
          if (!open && add) clearSettingsAdd()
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
