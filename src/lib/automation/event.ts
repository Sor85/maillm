import "server-only"

import { bodyForAI } from "@/lib/ai/analyze"
import { findCategory } from "@/lib/categories"
import { getCategories } from "@/lib/category-store"
import type { Account, Message } from "@/lib/db/schema"
import { getSetting, setSetting } from "@/lib/settings"

/** 发往外部平台的邮件事件，Webhook 默认请求体即此结构，字段名同时是模板变量名。 */
export interface MailEvent {
  event: "mail.matched" | "mail.test"
  messageId: number
  subject: string
  from: string
  fromName: string
  fromAddress: string
  source: string
  account: string
  accountEmail: string
  summary: string
  keyPoints: string[]
  importance: number | null
  category: string
  categoryId: string | null
  isAd: boolean | null
  date: string
  snippet: string
  body: string
  link: string
  rule: string
  reason: string
}

export interface AutomationSettings {
  /** MailLM 的外部访问地址，用于在通知中附带邮件链接 */
  publicURL: string
}

export async function getAutomationSettings(): Promise<AutomationSettings> {
  return { publicURL: "", ...(await getSetting<Partial<AutomationSettings>>("automation")) }
}

export async function updateAutomationSettings(patch: Partial<AutomationSettings>) {
  const next = { ...(await getAutomationSettings()), ...patch }
  await setSetting("automation", next)
  return next
}

export function messageLink(publicURL: string, id: number) {
  return publicURL ? `${publicURL.replace(/\/+$/, "")}/inbox?id=${id}` : ""
}

export async function buildEvent(m: Message, account: Pick<Account, "name" | "email"> | undefined, extra: { rule: string; reason?: string; test?: boolean }): Promise<MailEvent> {
  const [categories, { publicURL }] = await Promise.all([getCategories(), getAutomationSettings()])
  return {
    event: extra.test ? "mail.test" : "mail.matched",
    messageId: m.id,
    subject: m.subject || "（无主题）",
    from: m.fromName ? `${m.fromName} <${m.fromAddress}>` : m.fromAddress,
    fromName: m.fromName ?? "",
    fromAddress: m.fromAddress,
    source: m.sourceName ?? m.fromName ?? m.fromAddress,
    account: account?.name || account?.email || "",
    accountEmail: account?.email ?? "",
    summary: m.summary ?? "",
    keyPoints: m.keyPoints ?? [],
    importance: m.importance,
    category: m.category ? findCategory(categories, m.category).label : "",
    categoryId: m.category,
    isAd: m.isAd,
    date: m.date.toLocaleString("zh-CN", { hour12: false }),
    snippet: m.snippet,
    body: bodyForAI(m, 3000),
    link: messageLink(publicURL, m.id),
    rule: extra.rule,
    reason: extra.reason ?? "",
  }
}

function varText(e: MailEvent, key: string) {
  const v = (e as unknown as Record<string, unknown>)[key]
  if (Array.isArray(v)) return v.map((x) => `• ${x}`).join("\n")
  if (v === null || v === undefined) return ""
  return String(v)
}

/** 替换 {{变量}}；escape 用于 JSON 等需要转义的模板，未知变量保留原样。 */
export function renderTemplate(tpl: string, e: MailEvent, escape?: (s: string) => string) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, key: string) => {
    if (!(key in e)) return all
    const s = varText(e, key)
    return escape ? escape(s) : s
  })
}

export const jsonEscape = (s: string) => JSON.stringify(s).slice(1, -1)

const STARS = (n: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "")

/** 通道默认的纯文本格式：主题、来源、重要度、摘要、要点与链接。 */
export function defaultText(e: MailEvent) {
  return [
    `【新邮件】${e.subject}`,
    `来自：${e.source === e.fromAddress ? e.from : `${e.source}（${e.fromAddress}）`}`,
    e.account && `收件：${e.account}`,
    e.importance && `重要程度：${STARS(e.importance)}${e.category ? ` · ${e.category}` : ""}`,
    e.summary && `\n${e.summary}`,
    e.keyPoints.length ? e.keyPoints.map((k) => `• ${k}`).join("\n") : "",
    !e.summary && e.snippet && `\n${e.snippet}`,
    e.reason && `\n命中原因：${e.reason}`,
    e.link && `\n${e.link}`,
  ]
    .filter(Boolean)
    .join("\n")
}

export function defaultMarkdown(e: MailEvent) {
  return [
    `### ${e.subject}`,
    `**来自**：${e.source}（${e.fromAddress}）`,
    e.account && `**收件**：${e.account}`,
    e.importance && `**重要程度**：${STARS(e.importance)}${e.category ? ` · ${e.category}` : ""}`,
    e.summary && `\n${e.summary}`,
    e.keyPoints.length ? e.keyPoints.map((k) => `- ${k}`).join("\n") : "",
    !e.summary && e.snippet && `\n> ${e.snippet}`,
    e.reason && `\n命中原因：${e.reason}`,
    e.link && `\n[打开邮件](${e.link})`,
  ]
    .filter(Boolean)
    .join("\n")
}
