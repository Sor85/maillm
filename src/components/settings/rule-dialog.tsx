"use client"

import * as React from "react"
import { toast } from "sonner"
import { IconCheck, IconChevronDown, IconCircleCheck, IconCircleX, IconLoader2, IconPlayerPlay, IconSparkles } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { ago } from "@/lib/format"
import { SENDER_TYPES, slotColor } from "@/lib/categories"
import { TEMPLATE_VARS } from "@/lib/automation/channel-types"
import type { AutomationConditions, SenderType } from "@/lib/db/schema"
import { useAccounts, useAISettings, useCategories, type AutomationView, type ChannelView } from "@/hooks/use-data"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { ChannelGlyph, OptionChip, TagInput, toggleIn } from "./automation-parts"

const EMPTY: AutomationConditions = {
  accountIds: [],
  senders: [],
  keywords: [],
  keywordScope: "all",
  excludeKeywords: [],
  categories: [],
  minImportance: null,
  isAd: null,
  senderTypes: [],
  requireAuth: false,
}

interface Draft {
  name: string
  enabled: boolean
  conditions: AutomationConditions
  aiCondition: string
  channelIds: number[]
  template: string
}

interface Preview {
  scanned: number
  hardHits: number
  results: { id: number; subject: string; from: string; date: number; matched: boolean | null; reason: string }[]
}

function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-[11.5px] leading-[17px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl bg-muted/30 p-3.5 ring-1 ring-border/60">
      <div className="text-[12.5px] font-semibold">{title}</div>
      {children}
    </div>
  )
}

export function RuleDialog({
  open,
  rule,
  channels,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  rule: AutomationView | null
  channels: ChannelView[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const { data: accounts } = useAccounts()
  const { list: categories } = useCategories()
  const { data: ai } = useAISettings()
  const [draft, setDraft] = React.useState<Draft>(() =>
    rule
      ? { name: rule.name, enabled: rule.enabled, conditions: { ...EMPTY, ...rule.conditions }, aiCondition: rule.aiCondition, channelIds: rule.channelIds, template: rule.template }
      : { name: "", enabled: true, conditions: EMPTY, aiCondition: "", channelIds: channels.length === 1 ? [channels[0].id] : [], template: "" }
  )
  const [advanced, setAdvanced] = React.useState(() => !!rule && (rule.conditions.senderTypes?.length > 0 || rule.conditions.isAd !== null || rule.conditions.requireAuth))
  const [showTemplate, setShowTemplate] = React.useState(() => !!rule?.template)
  const [saving, setSaving] = React.useState(false)
  const [preview, setPreview] = React.useState<Preview | "run" | null>(null)
  const templateRef = React.useRef<HTMLTextAreaElement>(null)

  const c = draft.conditions
  const setC = <K extends keyof AutomationConditions>(k: K, v: AutomationConditions[K]) => setDraft((d) => ({ ...d, conditions: { ...d.conditions, [k]: v } }))
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const hasCondition =
    c.senders.length > 0 || c.keywords.length > 0 || c.categories.length > 0 || c.minImportance !== null || c.isAd !== null || c.senderTypes.length > 0 || c.requireAuth || !!draft.aiCondition.trim()
  const problem = !draft.name.trim() ? "填写规则名称" : !hasCondition ? "至少设置一个条件" : !draft.channelIds.length ? "至少选择一个通道" : null

  async function save() {
    if (problem) return
    setSaving(true)
    try {
      await api(rule ? `/api/automations/${rule.id}` : "/api/automations", { method: rule ? "PATCH" : "POST", json: draft })
      toast.success(rule ? "规则已保存" : `已添加规则「${draft.name.trim()}」`)
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function runPreview() {
    setPreview("run")
    try {
      setPreview(await api<Preview>("/api/automations/preview", { method: "POST", json: { conditions: draft.conditions, aiCondition: draft.aiCondition } }))
    } catch (e) {
      toast.error((e as Error).message)
      setPreview(null)
    }
  }

  function insertVar(key: string) {
    const el = templateRef.current
    const token = `{{${key}}}`
    if (!el) return set("template", draft.template + token)
    const start = el.selectionStart ?? draft.template.length
    const end = el.selectionEnd ?? start
    set("template", draft.template.slice(0, start) + token + draft.template.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const aiReady = ai?.configured && ai.autoAnalyze

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 text-[14px] leading-[1.55] sm:max-w-[640px]">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <DialogHeader className="px-5 pt-5 pb-3">
            <DialogTitle>{rule ? `编辑规则「${rule.name}」` : "新建规则"}</DialogTitle>
            <DialogDescription>新邮件同时满足所有已设置的条件时，发送到选中的通道。未设置的条件不参与判断。</DialogDescription>
          </DialogHeader>

          <ScrollArea viewportClassName="max-h-[min(620px,calc(100dvh-12rem))]">
            <div className="space-y-3 px-5 pb-4">
              <Field label="规则名称" htmlFor="rule-name">
                <Input id="rule-name" autoFocus={!rule} value={draft.name} maxLength={40} onChange={(e) => set("name", e.target.value)} placeholder="例如：重要邮件推送到 Telegram" />
              </Field>

              <Group title="匹配条件">
                {!!accounts?.length && accounts.length > 1 && (
                  <Field label="收件账户" hint="不选表示全部账户">
                    <div className="flex flex-wrap gap-1.5">
                      {accounts.map((a) => (
                        <OptionChip key={a.id} active={c.accountIds.includes(a.id)} onClick={() => setC("accountIds", toggleIn(c.accountIds, a.id))}>
                          {a.email}
                        </OptionChip>
                      ))}
                    </div>
                  </Field>
                )}
                <Field label="发件人" htmlFor="rule-senders" hint="完整地址或域名（域名含子域名），也可填名称片段；回车添加，命中任一即可">
                  <TagInput id="rule-senders" mono value={c.senders} onChange={(v) => setC("senders", v)} placeholder="boss@company.com、github.com、招商银行" />
                </Field>
                <Field label="包含关键词" htmlFor="rule-keywords" hint="不区分大小写，命中任一即可；写成 /表达式/ 按正则匹配">
                  <TagInput id="rule-keywords" value={c.keywords} onChange={(v) => setC("keywords", v)} placeholder="发票、面试、/验证码\s*\d{6}/" />
                </Field>
                <Field label="排除关键词" htmlFor="rule-exclude" hint="命中任一则不触发">
                  <TagInput id="rule-exclude" value={c.excludeKeywords} onChange={(v) => setC("excludeKeywords", v)} placeholder="退订、周报" />
                </Field>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[12px] text-muted-foreground">关键词范围</span>
                  <OptionChip active={c.keywordScope === "subject"} onClick={() => setC("keywordScope", "subject")}>
                    仅主题
                  </OptionChip>
                  <OptionChip active={c.keywordScope === "all"} onClick={() => setC("keywordScope", "all")}>
                    主题与正文
                  </OptionChip>
                </div>
                <Field label="分类" hint="需要 AI 分析；不选表示全部分类">
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((cat) => (
                      <OptionChip key={cat.id} color={slotColor(cat.color)} active={c.categories.includes(cat.id)} onClick={() => setC("categories", toggleIn(c.categories, cat.id))}>
                        {cat.label}
                      </OptionChip>
                    ))}
                  </div>
                </Field>
                <Field label="重要程度不低于" hint="需要 AI 分析，5 为最紧急重要">
                  <div className="flex flex-wrap gap-1.5">
                    {[null, 2, 3, 4, 5].map((n) => (
                      <OptionChip key={n ?? 0} active={c.minImportance === n} onClick={() => setC("minImportance", n)}>
                        {n === null ? "不限" : `${n} 级`}
                      </OptionChip>
                    ))}
                  </div>
                </Field>

                <button type="button" onClick={() => setAdvanced((a) => !a)} className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                  <IconChevronDown className={cn("size-3.5 transition-transform", advanced && "rotate-180")} />
                  更多条件
                </button>
                {advanced && (
                  <div className="space-y-3">
                    <Field label="广告邮件">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            [null, "不限"],
                            [false, "排除广告"],
                            [true, "只要广告"],
                          ] as const
                        ).map(([v, label]) => (
                          <OptionChip key={label} active={c.isAd === v} onClick={() => setC("isAd", v)}>
                            {label}
                          </OptionChip>
                        ))}
                      </div>
                    </Field>
                    <Field label="来源类型" hint="不选表示全部">
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(SENDER_TYPES) as SenderType[]).map((t) => (
                          <OptionChip key={t} active={c.senderTypes.includes(t)} onClick={() => setC("senderTypes", toggleIn(c.senderTypes, t))}>
                            {SENDER_TYPES[t]}
                          </OptionChip>
                        ))}
                      </div>
                    </Field>
                    <Field label="发件域名认证" hint="只匹配 DKIM / DMARC 认证通过的邮件，可排除仿冒发件人">
                      <div className="flex flex-wrap gap-1.5">
                        <OptionChip active={!c.requireAuth} onClick={() => setC("requireAuth", false)}>
                          不限
                        </OptionChip>
                        <OptionChip active={c.requireAuth} onClick={() => setC("requireAuth", true)}>
                          必须通过认证
                        </OptionChip>
                      </div>
                    </Field>
                  </div>
                )}
              </Group>

              <Group title="AI 判断">
                <Field
                  label="条件描述"
                  htmlFor="rule-ai"
                  hint="可留空。填写后，满足上方条件的邮件再交给 AI 判断，每封邮件调用一次模型，同一封邮件的多条规则合并为一次调用。"
                >
                  <Textarea
                    id="rule-ai"
                    rows={2}
                    value={draft.aiCondition}
                    maxLength={500}
                    onChange={(e) => set("aiCondition", e.target.value)}
                    placeholder="例如：需要我本人在截止日期前处理的事项，如账单缴费、合同签署、面试安排"
                    className="min-h-16 text-[13px]"
                  />
                </Field>
                {draft.aiCondition.trim() && !aiReady && <p className="text-[12px] text-[var(--status-warning)]">AI 服务未配置或未开启自动分析，AI 判断无法生效。</p>}
              </Group>

              <Group title="发送到">
                {channels.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {channels.map((ch) => {
                      const active = draft.channelIds.includes(ch.id)
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => set("channelIds", toggleIn(draft.channelIds, ch.id))}
                          className={cn("flex items-center gap-2.5 rounded-lg p-2 text-left ring-1 transition", active ? "bg-card ring-2 ring-foreground/50" : "bg-background/60 ring-border hover:bg-card")}
                        >
                          <ChannelGlyph type={ch.type} className="size-7" />
                          <span className="min-w-0 flex-1 truncate text-[13px]">{ch.name}</span>
                          {!ch.enabled && <span className="text-[11px] text-muted-foreground">已停用</span>}
                          {active && <IconCheck className="size-4 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-[12px] text-muted-foreground">还没有通道，请先在「通道」中添加。</p>
                )}

                <button type="button" onClick={() => setShowTemplate((s) => !s)} className="flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                  <IconChevronDown className={cn("size-3.5 transition-transform", showTemplate && "rotate-180")} />
                  自定义消息模板
                </button>
                {showTemplate && (
                  <div className="space-y-2">
                    <Textarea
                      ref={templateRef}
                      rows={4}
                      value={draft.template}
                      maxLength={4000}
                      onChange={(e) => set("template", e.target.value)}
                      placeholder={"留空使用默认格式。例如：\n{{source}} 发来「{{subject}}」\n{{summary}}\n{{link}}"}
                      className="min-h-24 font-mono text-[12px]"
                    />
                    <div className="flex flex-wrap gap-1">
                      {TEMPLATE_VARS.map((v) => (
                        <button
                          key={v.key}
                          type="button"
                          title={v.label}
                          onClick={() => insertVar(v.key)}
                          className="rounded-md bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground ring-1 ring-border hover:text-foreground"
                        >
                          {`{{${v.key}}}`}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11.5px] text-muted-foreground">模板用于推送与 bot 通道的消息正文；Webhook 的请求体在通道中单独配置。</p>
                  </div>
                )}
              </Group>

              <Group title="试运行">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 text-[12px] text-muted-foreground">用最近 200 封邮件检验条件，最多列出 8 封命中邮件{draft.aiCondition.trim() ? "并逐封调用 AI 判断" : ""}，不发送任何消息。</p>
                  <Button type="button" variant="outline" size="sm" onClick={runPreview} disabled={preview === "run" || !hasCondition}>
                    {preview === "run" ? <IconLoader2 className="animate-spin" /> : <IconPlayerPlay />}
                    试运行
                  </Button>
                </div>
                {preview && preview !== "run" && (
                  <div className="space-y-1.5">
                    <p className="text-[12px]">
                      最近 {preview.scanned} 封中有 <span className="font-semibold tabular-nums">{preview.hardHits}</span> 封满足匹配条件
                      {draft.aiCondition.trim() && preview.results.length ? `，AI 判断其中 ${preview.results.length} 封：` : preview.results.length ? "：" : "。"}
                    </p>
                    <ul className="space-y-1">
                      {preview.results.map((r) => (
                        <li key={r.id} className="flex items-start gap-2 rounded-lg bg-background px-2.5 py-1.5 text-[12px] ring-1 ring-border/60">
                          {r.matched === null ? (
                            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                          ) : r.matched ? (
                            <IconCircleCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--status-good)]" />
                          ) : (
                            <IconCircleX className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{r.subject}</span>
                            <span className="block truncate text-muted-foreground">
                              {r.from} · {ago(r.date)}
                              {r.reason && ` · ${r.reason}`}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Group>
            </div>
          </ScrollArea>

          <div className="flex items-center gap-2 border-t bg-muted/40 px-5 py-3">
            <span className="mr-auto flex min-w-0 items-center gap-1.5 truncate text-[11.5px] text-muted-foreground">
              {problem ?? (
                <>
                  <IconSparkles className="size-3.5 shrink-0" />
                  只对之后增量同步到的新邮件生效
                </>
              )}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" size="sm" disabled={!!problem || saving}>
              {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
              {rule ? "保存" : "创建"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
