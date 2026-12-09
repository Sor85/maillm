"use client"

import * as React from "react"
import { toast } from "sonner"
import { mutate } from "swr"
import { IconAlertTriangle, IconCheck, IconCircleCheck, IconCircleX, IconHistory, IconLoader2, IconMessageChatbot, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { channelDef } from "@/lib/automation/channel-types"
import { SENDER_TYPES } from "@/lib/categories"
import type { AutomationConditions } from "@/lib/db/schema"
import {
  useAccounts,
  useAutomationRuns,
  useAutomations,
  useAutomationSettings,
  useCategories,
  useChannels,
  type AutomationView,
  type ChannelView,
} from "@/hooks/use-data"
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
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { AutomationFlow, ChannelGlyph } from "./automation-parts"
import { ChannelDialog } from "./channel-dialog"
import { RuleDialog } from "./rule-dialog"
import { Section } from "./settings-section"

/** 把规则条件压缩为一行说明。 */
function useConditionSummary() {
  const { find } = useCategories()
  const { data: accounts } = useAccounts()
  return (c: AutomationConditions, ai: string) => {
    const parts: string[] = []
    if (c.accountIds.length) parts.push(`账户 ${c.accountIds.map((id) => accounts?.find((a) => a.id === id)?.email ?? `#${id}`).join("、")}`)
    if (c.senders.length) parts.push(`发件人 ${c.senders.join("、")}`)
    if (c.keywords.length) parts.push(`${c.keywordScope === "subject" ? "主题" : "内容"}含 ${c.keywords.join("、")}`)
    if (c.excludeKeywords.length) parts.push(`排除 ${c.excludeKeywords.join("、")}`)
    if (c.categories.length) parts.push(`分类 ${c.categories.map((id) => find(id).label).join("、")}`)
    if (c.minImportance) parts.push(`重要度 ≥ ${c.minImportance}`)
    if (c.isAd !== null) parts.push(c.isAd ? "广告" : "非广告")
    if (c.senderTypes.length) parts.push(`来源 ${c.senderTypes.map((t) => SENDER_TYPES[t]).join("、")}`)
    if (c.requireAuth) parts.push("认证通过")
    if (ai.trim()) parts.push(`AI：${ai.trim()}`)
    return parts.join(" · ") || "无条件"
  }
}

function refresh() {
  // 规则、通道与执行记录相互引用，统一刷新
  return Promise.all(["/api/channels", "/api/automations", "/api/automations/runs"].map((k) => mutate(k)))
}

/** 自动化：通道管理、规则管理、外部访问地址与最近执行记录。 */
export function AutomationSettings() {
  const { data: channels } = useChannels()
  const { data: rules } = useAutomations()
  const { data: settings, mutate: mutateSettings } = useAutomationSettings()
  const summary = useConditionSummary()

  const [channelDialog, setChannelDialog] = React.useState<{ open: boolean; channel: ChannelView | null; key: number }>({ open: false, channel: null, key: 0 })
  const [ruleDialog, setRuleDialog] = React.useState<{ open: boolean; rule: AutomationView | null; key: number }>({ open: false, rule: null, key: 0 })
  const [removing, setRemoving] = React.useState<{ kind: "channel"; item: ChannelView } | { kind: "rule"; item: AutomationView } | null>(null)
  const [publicURL, setPublicURL] = React.useState<string | null>(null)
  const [savingURL, setSavingURL] = React.useState(false)

  const openChannel = (channel: ChannelView | null) => setChannelDialog((d) => ({ open: true, channel, key: d.key + 1 }))
  const openRule = (rule: AutomationView | null) => setRuleDialog((d) => ({ open: true, rule, key: d.key + 1 }))

  async function patch(url: string, body: unknown) {
    try {
      await api(url, { method: "PATCH", json: body })
      await refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function remove() {
    if (!removing) return
    try {
      await api(removing.kind === "channel" ? `/api/channels/${removing.item.id}` : `/api/automations/${removing.item.id}`, { method: "DELETE" })
      toast.success(`已删除「${removing.item.name}」`)
      await refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setRemoving(null)
    }
  }

  async function saveURL() {
    if (publicURL === null) return
    setSavingURL(true)
    try {
      await mutateSettings(await api<{ publicURL: string }>("/api/settings/automation", { method: "PUT", json: { publicURL: publicURL.trim() } }), { revalidate: false })
      setPublicURL(null)
      toast.success("访问地址已保存")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSavingURL(false)
    }
  }

  if (!channels || !rules || !settings) {
    return (
      <div className="space-y-3 py-6">
        <Skeleton className="h-[120px] rounded-xl" />
        <Skeleton className="h-[160px] rounded-xl" />
      </div>
    )
  }

  const channelName = new Map(channels.map((c) => [c.id, c]))
  const urlValue = publicURL ?? settings.publicURL

  return (
    <div className="text-[13px] leading-5">
      <AutomationFlow
        rules={rules.length}
        enabledRules={rules.filter((r) => r.enabled).length}
        channelTypes={channels.filter((c) => c.enabled).map((c) => c.type)}
      />
      <Section title="通道" description="消息推送、AI 平台与双向 bot。规则命中后发送到通道；Telegram 与 QQ 通道开启交互后，可在对话中查询和回复邮件。">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((ch) => {
            const def = channelDef(ch.type)
            return (
              <li key={ch.id} className={cn("flex flex-col gap-2 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60", !ch.enabled && "opacity-60")}>
                <div className="flex items-start gap-2.5">
                  <ChannelGlyph type={ch.type} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">{ch.name}</div>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      <span className="truncate">{def?.label ?? ch.type}</span>
                      {ch.interactive && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-accent px-1 text-[10.5px] text-accent-foreground">
                          <IconMessageChatbot className="size-3" />
                          交互
                        </span>
                      )}
                    </div>
                  </div>
                  <Switch size="sm" checked={ch.enabled} onCheckedChange={(v) => void patch(`/api/channels/${ch.id}`, { enabled: v })} aria-label={ch.enabled ? "停用通道" : "启用通道"} />
                </div>
                <div className="flex items-center gap-1 text-[11.5px]">
                  {ch.lastError ? (
                    <span className="flex min-w-0 flex-1 items-center gap-1 text-destructive" title={ch.lastError}>
                      <IconAlertTriangle className="size-3.5 shrink-0" />
                      <span className="truncate">{ch.lastError}</span>
                    </span>
                  ) : (
                    <span className="flex-1 truncate text-muted-foreground">{ch.lastUsedAt ? `${ago(ch.lastUsedAt)}发送` : "尚未发送"}</span>
                  )}
                  <Button variant="ghost" size="icon-xs" aria-label={`编辑${ch.name}`} onClick={() => openChannel(ch)}>
                    <IconPencil />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`删除${ch.name}`} className="hover:text-destructive" onClick={() => setRemoving({ kind: "channel", item: ch })}>
                    <IconTrash />
                  </Button>
                </div>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => openChannel(null)}
              className="flex size-full min-h-[84px] items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-[13px] text-muted-foreground transition hover:border-primary/40 hover:bg-accent/40 hover:text-foreground"
            >
              <IconPlus className="size-4" />
              添加通道
            </button>
          </li>
        </ul>
      </Section>

      <Section title="规则" description="规则只处理之后增量同步到的新邮件：开启 AI 分析时在分析完成后判断，收件时间超过 3 天的邮件不触发。同一封邮件对同一通道只发送一次。">
        {rules.length ? (
          <ul className="space-y-2">
            {rules.map((r) => (
              <li key={r.id} className={cn("flex items-start gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60", !r.enabled && "opacity-60")}>
                <Switch className="mt-0.5" checked={r.enabled} onCheckedChange={(v) => void patch(`/api/automations/${r.id}`, { enabled: v })} aria-label={r.enabled ? "停用规则" : "启用规则"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium">{r.name}</span>
                    <span className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums">
                      触发 {r.hits} 次{r.lastHitAt ? ` · ${ago(r.lastHitAt)}` : ""}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[12px] text-muted-foreground">{summary(r.conditions, r.aiCondition)}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {r.channelIds.map((id) => {
                      const ch = channelName.get(id)
                      return ch ? (
                        <span key={id} className="inline-flex items-center gap-1 rounded-md bg-background px-1.5 py-0.5 text-[11.5px] ring-1 ring-border/60">
                          <ChannelGlyph type={ch.type} className="size-4 rounded bg-transparent ring-0 [&_svg]:size-3.5" />
                          {ch.name}
                        </span>
                      ) : null
                    })}
                    {!r.channelIds.some((id) => channelName.has(id)) && <span className="text-[11.5px] text-[var(--status-warning)]">没有可用通道</span>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon-sm" aria-label={`编辑${r.name}`} onClick={() => openRule(r)}>
                    <IconPencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`删除${r.name}`} className="hover:text-destructive" onClick={() => setRemoving({ kind: "rule", item: r })}>
                    <IconTrash />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-muted-foreground">{channels.length ? "还没有规则。" : "还没有规则，先添加一个通道。"}</p>
        )}
        <Button variant="outline" size="sm" onClick={() => openRule(null)} disabled={!channels.length}>
          <IconPlus />
          新建规则
        </Button>
      </Section>

      <Section title="访问地址" description="MailLM 在浏览器中的访问地址，用于在通知中附带「打开邮件」链接，以及生成 OneBot 回调地址。留空则通知不带链接。">
        <div className="flex gap-2">
          <Input
            value={urlValue}
            onChange={(e) => setPublicURL(e.target.value)}
            placeholder="http://192.168.1.10:3000"
            autoComplete="off"
            spellCheck={false}
            className="max-w-[360px] font-mono text-[12.5px]"
          />
          <Button variant="outline" size="sm" className="h-8" onClick={saveURL} disabled={publicURL === null || publicURL.trim() === settings.publicURL || savingURL}>
            {savingURL ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
            保存
          </Button>
          {!settings.publicURL && (
            <Button variant="ghost" size="sm" className="h-8 text-muted-foreground" onClick={() => setPublicURL(window.location.origin)}>
              使用当前地址
            </Button>
          )}
        </div>
      </Section>

      <RunLog />

      <ChannelDialog
        key={`c${channelDialog.key}`}
        open={channelDialog.open}
        channel={channelDialog.channel}
        publicURL={settings.publicURL}
        onOpenChange={(open) => setChannelDialog((d) => ({ ...d, open }))}
        onSaved={() => void refresh()}
      />
      <RuleDialog
        key={`r${ruleDialog.key}`}
        open={ruleDialog.open}
        rule={ruleDialog.rule}
        channels={channels}
        onOpenChange={(open) => setRuleDialog((d) => ({ ...d, open }))}
        onSaved={() => void refresh()}
      />

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              删除{removing?.kind === "channel" ? "通道" : "规则"}「{removing?.item.name}」？
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.kind === "channel"
                ? "通道会从引用它的规则中移除，交互 bot 随之停止。执行记录保留。"
                : "规则及其执行记录会被删除，不影响通道。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function RunLog() {
  const { data: runs } = useAutomationRuns()
  return (
    <Section title="执行记录" description="最近 50 条发送记录，保留 30 天。">
      {!runs ? (
        <Skeleton className="h-[80px] rounded-xl" />
      ) : runs.length ? (
        <ul className="divide-y rounded-xl ring-1 ring-border/60">
          {runs.map((r) => (
            <li key={r.id} className="flex items-start gap-2.5 px-3 py-2">
              {r.status === "success" ? (
                <IconCircleCheck className="mt-0.5 size-4 shrink-0 text-[var(--status-good)]" />
              ) : (
                <IconCircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[12.5px]">
                  <span className="truncate font-medium">{r.kind === "test" ? "通道测试" : (r.rule ?? "已删除的规则")}</span>
                  {r.channel && <span className="shrink-0 text-muted-foreground">→ {r.channel}</span>}
                  <span className="ml-auto shrink-0 text-[11.5px] text-muted-foreground">{ago(r.createdAt)}</span>
                </div>
                {r.subject && <div className="truncate text-[12px] text-foreground/80">{r.subject}</div>}
                {r.detail && (
                  <div className={cn("truncate text-[11.5px]", r.status === "failed" ? "text-destructive" : "text-muted-foreground")} title={r.detail}>
                    {r.detail}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex h-[88px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed text-[12px] text-muted-foreground">
          <IconHistory className="size-5 opacity-60" stroke={1.6} />
          规则命中或测试通道后在此显示发送结果
        </div>
      )}
    </Section>
  )
}
