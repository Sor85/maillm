"use client"

import * as React from "react"
import { toast } from "sonner"
import { IconCheck, IconPhoto, IconPhotoOff, IconPlus, IconShieldCheck, IconX } from "@tabler/icons-react"
import { cn } from "cn"
import { useMailSettings, type MailSettings } from "@/hooks/use-data"
import { api } from "@/lib/fetcher"
import { normalizeTrusted, type RemoteImageMode } from "@/lib/mail/trust"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ActivePill } from "@/components/ui/active-pill"

const MODES: { id: RemoteImageMode; label: string; description: string; icon: typeof IconPhoto }[] = [
  {
    id: "block",
    label: "始终拦截",
    description: "所有远程图片默认不加载，发件方无法通过追踪像素得知邮件已打开。",
    icon: IconPhotoOff,
  },
  {
    id: "trusted",
    label: "可信来源自动加载",
    description: "可信名单中的发件人、往来联系人，以及发件域名通过 DKIM / DMARC 认证的邮件自动加载，其余拦截。",
    icon: IconShieldCheck,
  },
  {
    id: "always",
    label: "始终加载",
    description: "所有邮件的远程图片直接加载，打开邮件即会向发件方暴露阅读状态与 IP。",
    icon: IconPhoto,
  },
]

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b py-6 last:border-0 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="text-[13.5px] font-semibold">{title}</h3>
        {description && <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  )
}

/** 阅读与隐私设置：远程图片加载策略与可信发件人名单，修改即时保存。 */
export function ReadingSettings() {
  const { data, mutate } = useMailSettings()
  const [entry, setEntry] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  async function save(body: Partial<MailSettings> & { trust?: string; untrust?: string }) {
    setBusy(true)
    try {
      await mutate(await api<MailSettings>("/api/settings/mail", { method: "PUT", json: body }), { revalidate: false })
      return true
    } catch (e) {
      toast.error((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const normalized = normalizeTrusted(entry)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!normalized) return
    if (await save({ trust: normalized })) setEntry("")
  }

  if (!data) {
    return (
      <div className="space-y-3 py-6">
        <Skeleton className="h-[220px] rounded-xl" />
        <Skeleton className="h-[140px] rounded-xl" />
      </div>
    )
  }

  return (
    <div className="text-[13px] leading-5">
      <Section title="远程图片" description="邮件中的远程图片常被用作追踪像素，用于统计打开时间与位置。">
        <div role="radiogroup" aria-label="远程图片加载策略" className="grid gap-2 lg:grid-cols-3">
          {MODES.map((mode) => {
            const active = data.remoteImages === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy}
                onClick={() => !active && void save({ remoteImages: mode.id })}
                className={cn(
                  "relative flex flex-col items-start gap-2 rounded-xl p-3 text-left ring-1 transition",
                  active ? "bg-card shadow-[var(--panel-shadow)] ring-primary/60" : "bg-muted/40 ring-border/70 hover:bg-card"
                )}
              >
                <mode.icon className="size-5 text-muted-foreground" stroke={1.8} />
                <span className="text-[13px] font-medium">{mode.label}</span>
                <span className="text-[12px] leading-[18px] text-muted-foreground">{mode.description}</span>
                {active && (
                  <ActivePill
                    layoutId="image-mode-check"
                    dep={data.remoteImages}
                    className="absolute top-2.5 right-2.5 flex size-[18px] items-center justify-center rounded-full bg-primary text-primary-foreground"
                  >
                    <IconCheck className="size-3" stroke={3} />
                  </ActivePill>
                )}
              </button>
            )
          })}
        </div>
      </Section>

      <Section
        title="可信名单"
        description="填写完整邮箱地址或域名，域名同时覆盖其子域名。也可在邮件的图片拦截提示中直接添加。"
      >
        {data.remoteImages !== "trusted" && (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-[12px] text-muted-foreground">
            名单仅在「可信来源自动加载」策略下生效。
          </p>
        )}
        <form onSubmit={add} className="flex gap-2">
          <Input
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            placeholder="news@example.com 或 example.com"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!entry.trim() && !normalized}
            className="max-w-[360px] font-mono text-[12.5px]"
          />
          <Button type="submit" variant="outline" size="sm" className="h-8" disabled={!normalized || busy}>
            <IconPlus />
            添加
          </Button>
        </form>
        {data.trustedSenders.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {data.trustedSenders.map((t) => (
              <li
                key={t}
                className="inline-flex items-center gap-1 rounded-md bg-muted/60 py-0.5 pr-0.5 pl-2 font-mono text-[12px] ring-1 ring-border/60"
              >
                {t}
                <button
                  type="button"
                  aria-label={`移除 ${t}`}
                  disabled={busy}
                  onClick={() => void save({ untrust: t })}
                  className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                >
                  <IconX className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-muted-foreground">名单为空。往来联系人与通过认证的发件域名不需要手动添加。</p>
        )}
      </Section>
    </div>
  )
}
