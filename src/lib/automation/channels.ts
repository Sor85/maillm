import "server-only"

import crypto from "node:crypto"
import { eq } from "drizzle-orm"
import { decrypt, encrypt } from "@/lib/crypto"
import { channels, db, ready, type Channel } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { CHANNEL_TYPES, channelDef, fieldActive, type ChannelType } from "./channel-types"
import { defaultMarkdown, defaultText, jsonEscape, renderTemplate, type MailEvent } from "./event"

export type ChannelConfig = Record<string, string>

export function readConfig(c: Pick<Channel, "config">): ChannelConfig {
  try {
    return JSON.parse(decrypt(c.config)) as ChannelConfig
  } catch {
    return {}
  }
}

export function writeConfig(cfg: ChannelConfig) {
  return encrypt(JSON.stringify(cfg))
}

/** 返回前端的视图：secret 字段只标记是否已设置。 */
export function publicChannel(c: Channel) {
  const def = channelDef(c.type)
  const cfg = readConfig(c)
  const config: Record<string, string> = {}
  const secrets: Record<string, boolean> = {}
  for (const f of def?.fields ?? []) {
    if (f.secret) secrets[f.key] = !!cfg[f.key]
    else config[f.key] = cfg[f.key] ?? ""
  }
  const { config: _cipher, ...rest } = c
  void _cipher
  return { ...rest, config, secrets }
}

export type PublicChannel = ReturnType<typeof publicChannel>

/**
 * 合并编辑提交：secret 字段为 undefined 或空字符串时保留原值，null 时清除。
 * 返回校验后的配置，缺少必填项时抛错。
 */
export function mergeConfig(type: ChannelType, prev: ChannelConfig, input: Record<string, string | null | undefined>) {
  const def = channelDef(type)
  if (!def) throw new Error("不支持的通道类型")
  const next: ChannelConfig = { ...def.defaults }
  for (const f of def.fields) {
    const v = input[f.key]
    if (f.secret) {
      if (v === null) continue
      next[f.key] = v ? v.trim() : (prev[f.key] ?? "")
    } else {
      next[f.key] = (v ?? prev[f.key] ?? def.defaults?.[f.key] ?? "").trim()
    }
  }
  for (const f of def.fields) {
    if (f.required && fieldActive(f, next) && !next[f.key]) throw new Error(`请填写「${f.label}」`)
  }
  return next
}

export class SendError extends Error {
  constructor(
    message: string,
    public retryable = true
  ) {
    super(message)
  }
}

async function request(url: string, init: RequestInit & { timeout?: number } = {}) {
  const { timeout = 15_000, ...rest } = init
  let res: Response
  try {
    res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeout) })
  } catch (e) {
    throw new SendError(`请求失败：${errorText((e as { cause?: unknown }).cause ?? e)}`)
  }
  const text = await res.text()
  if (!res.ok) throw new SendError(`HTTP ${res.status}：${text.slice(0, 300)}`, res.status >= 500 || res.status === 429)
  return text
}

function parse<T>(text: string): T {
  try {
    return JSON.parse(text) as T
  } catch {
    throw new SendError(`返回内容不是 JSON：${text.slice(0, 200)}`, false)
  }
}

const postJson = (url: string, body: unknown, headers: Record<string, string> = {}, timeout?: number) =>
  request(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), timeout })

/** 一次投递的内容：text 为纯文本，custom 表示用户自定义了模板（各平台不再附加默认排版）。 */
export interface Outbound {
  event: MailEvent
  text: string
  markdown: string
  custom: boolean
}

export function outboundOf(event: MailEvent, template: string): Outbound {
  if (template.trim()) {
    const text = renderTemplate(template, event)
    return { event, text, markdown: text, custom: true }
  }
  return { event, text: defaultText(event), markdown: defaultMarkdown(event), custom: false }
}

export interface SendResult {
  detail: string
  /** 平台侧消息 id，用于把用户对通知的回复关联回邮件 */
  platformMessageId?: string
}

function list(raw: string | undefined) {
  return (raw ?? "")
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export const allowedIds = list

function parseHeaders(raw: string | undefined) {
  const headers: Record<string, string> = {}
  for (const line of (raw ?? "").split("\n")) {
    const i = line.indexOf(":")
    if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return headers
}

// ---- 各平台发送实现 ----

export function telegramApi(cfg: ChannelConfig, method: string) {
  return `${(cfg.apiBase || "https://api.telegram.org").replace(/\/+$/, "")}/bot${cfg.token}/${method}`
}

export async function telegramCall<T = unknown>(cfg: ChannelConfig, method: string, body: unknown, timeout?: number) {
  const r = parse<{ ok: boolean; result?: T; description?: string; error_code?: number }>(
    await request(telegramApi(cfg, method), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      timeout,
    }).catch((e: SendError) => {
      // Telegram 出错时也返回 JSON 描述，从 HTTP 错误文本中取出
      const m = e.message.match(/\{[\s\S]*\}$/)
      if (m) return m[0]
      throw e
    })
  )
  if (!r.ok) throw new SendError(`Telegram：${r.description ?? "请求失败"}`, (r.error_code ?? 0) >= 500 || r.error_code === 429)
  return r.result as T
}

/** Telegram 消息长度上限 4096 字。 */
export const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

async function sendTelegram(cfg: ChannelConfig, o: Outbound, interactive: boolean): Promise<SendResult> {
  const buttons = []
  if (interactive && o.event.messageId > 0) {
    buttons.push({ text: "标为已读", callback_data: `seen:${o.event.messageId}` }, { text: "AI 起草回复", callback_data: `draft:${o.event.messageId}` })
  }
  if (o.event.link) buttons.push({ text: "打开邮件", url: o.event.link })
  const msg = await telegramCall<{ message_id: number }>(cfg, "sendMessage", {
    chat_id: cfg.chatId,
    text: clip(o.text, 4000),
    link_preview_options: { is_disabled: true },
    ...(buttons.length ? { reply_markup: { inline_keyboard: [buttons] } } : {}),
  })
  return { detail: "已发送", platformMessageId: String(msg.message_id) }
}

export async function onebotCall<T = unknown>(cfg: ChannelConfig, action: string, params: unknown) {
  const r = parse<{ status: string; retcode: number; data?: T; message?: string; wording?: string }>(
    await postJson(`${cfg.baseURL.replace(/\/+$/, "")}/${action}`, params, cfg.accessToken ? { Authorization: `Bearer ${cfg.accessToken}` } : {})
  )
  if (r.status === "failed" || (r.retcode !== 0 && r.retcode !== 1)) throw new SendError(`OneBot：${r.wording || r.message || `retcode ${r.retcode}`}`, false)
  return r.data as T
}

export function onebotSegments(text: string, mention?: string) {
  return [...(mention ? [{ type: "at", data: { qq: mention } }, { type: "text", data: { text: " " } }] : []), { type: "text", data: { text } }]
}

async function sendOneBot(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const group = cfg.targetType === "group"
  const data = await onebotCall<{ message_id: number }>(cfg, "send_msg", {
    message_type: group ? "group" : "private",
    [group ? "group_id" : "user_id"]: Number(cfg.targetId),
    message: onebotSegments(clip(o.text, 3000), group ? cfg.mention : undefined),
  })
  return { detail: "已发送", platformMessageId: data?.message_id !== undefined ? String(data.message_id) : undefined }
}

async function sendWebhook(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const tpl = cfg.body?.trim()
  let body: string
  let type = "application/json"
  if (tpl) {
    const looksJson = /^[[{]/.test(tpl)
    body = renderTemplate(tpl, o.event, looksJson ? jsonEscape : undefined)
    if (!looksJson) type = "text/plain; charset=utf-8"
  } else {
    body = JSON.stringify({ ...o.event, text: o.text })
  }
  const headers: Record<string, string> = { "Content-Type": type, "User-Agent": "MailLM", ...parseHeaders(cfg.headers) }
  if (cfg.secret) headers["X-MailLM-Signature"] = `sha256=${crypto.createHmac("sha256", cfg.secret).update(body).digest("hex")}`
  const text = await request(cfg.url, { method: cfg.method || "POST", headers, body })
  return { detail: text ? `已发送 · 响应 ${clip(text.replace(/\s+/g, " "), 160)}` : "已发送" }
}

/** Dify 聊天类应用（含 Agent）只支持流式响应，读取 SSE 直到结束并取回答案。 */
async function sendDify(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const base = cfg.baseURL.replace(/\/+$/, "")
  const headers = { Authorization: `Bearer ${cfg.apiKey}` }
  const user = cfg.user || "maillm"
  const { messageId: _id, keyPoints, ...fields } = o.event
  void _id
  const inputs = { ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === null ? "" : String(v)])), keyPoints: keyPoints.join("\n") }
  if (cfg.mode === "workflow") {
    const r = parse<{ data?: { status: string; error?: string; outputs?: unknown } }>(
      await postJson(`${base}/workflows/run`, { inputs: { ...inputs, [cfg.inputKey || "email"]: o.text }, response_mode: "blocking", user }, headers, 120_000)
    )
    if (r.data?.status && r.data.status !== "succeeded") throw new SendError(`Dify 工作流：${r.data.error ?? r.data.status}`, false)
    return { detail: `工作流已完成 · ${clip(JSON.stringify(r.data?.outputs ?? {}), 160)}` }
  }
  const raw = await postJson(`${base}/chat-messages`, { inputs: {}, query: o.text, response_mode: "streaming", user }, headers, 120_000)
  let answer = ""
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data:")) continue
    try {
      const ev = JSON.parse(line.slice(5)) as { event: string; answer?: string; message?: string }
      if (ev.event === "message" || ev.event === "agent_message") answer += ev.answer ?? ""
      if (ev.event === "error") throw new SendError(`Dify：${ev.message ?? "执行失败"}`, false)
    } catch (e) {
      if (e instanceof SendError) throw e
    }
  }
  return { detail: answer ? `已处理 · ${clip(answer.replace(/\s+/g, " "), 160)}` : "已发送" }
}

async function sendCoze(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const r = parse<{ code: number; msg: string; data?: { id: string; status: string } }>(
    await postJson(
      `${(cfg.baseURL || "https://api.coze.cn").replace(/\/+$/, "")}/v3/chat`,
      { bot_id: cfg.botId, user_id: cfg.user || "maillm", stream: false, auto_save_history: true, additional_messages: [{ role: "user", content: o.text, content_type: "text" }] },
      { Authorization: `Bearer ${cfg.token}` }
    )
  )
  if (r.code !== 0) throw new SendError(`Coze：${r.msg}`, false)
  return { detail: `智能体已开始处理 · ${r.data?.id ?? ""}` }
}

/** 钉钉、飞书加签：时间戳 + 密钥做 HMAC-SHA256。 */
function dingtalkUrl(cfg: ChannelConfig) {
  if (!cfg.secret) return cfg.url
  const ts = Date.now()
  const sign = crypto.createHmac("sha256", cfg.secret).update(`${ts}\n${cfg.secret}`).digest("base64")
  return `${cfg.url}&timestamp=${ts}&sign=${encodeURIComponent(sign)}`
}

async function sendDingtalk(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const r = parse<{ errcode: number; errmsg: string }>(await postJson(dingtalkUrl(cfg), { msgtype: "markdown", markdown: { title: o.event.subject, text: o.markdown } }))
  if (r.errcode !== 0) throw new SendError(`钉钉：${r.errmsg}`, false)
  return { detail: "已发送" }
}

// 企业微信 Markdown 上限 4096 字节，中文约 1300 字
async function sendWecom(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const r = parse<{ errcode: number; errmsg: string }>(await postJson(cfg.url, { msgtype: "markdown", markdown: { content: clip(o.markdown, 1300) } }))
  if (r.errcode !== 0) throw new SendError(`企业微信：${r.errmsg}`, false)
  return { detail: "已发送" }
}

async function sendFeishu(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const sign: Record<string, string> = {}
  if (cfg.secret) {
    const ts = Math.floor(Date.now() / 1000)
    sign.timestamp = String(ts)
    sign.sign = crypto.createHmac("sha256", `${ts}\n${cfg.secret}`).update("").digest("base64")
  }
  const r = parse<{ code?: number; msg?: string; StatusCode?: number }>(
    await postJson(cfg.url, {
      ...sign,
      msg_type: "interactive",
      card: {
        header: { title: { tag: "plain_text", content: clip(o.event.subject, 100) }, template: (o.event.importance ?? 0) >= 4 ? "red" : "blue" },
        elements: [{ tag: "markdown", content: o.custom ? o.text : o.markdown.replace(/^### .*\n/, "") }],
      },
    })
  )
  const code = r.code ?? r.StatusCode ?? 0
  if (code !== 0) throw new SendError(`飞书：${r.msg ?? code}`, false)
  return { detail: "已发送" }
}

async function sendBark(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const r = parse<{ code: number; message: string }>(
    await postJson(`${cfg.server.replace(/\/+$/, "")}/push`, {
      device_key: cfg.key,
      title: o.event.subject,
      body: o.custom ? o.text : o.event.summary || o.event.snippet,
      subtitle: o.event.source,
      group: "MailLM",
      level: (o.event.importance ?? 0) >= 4 ? "timeSensitive" : "active",
      ...(o.event.link ? { url: o.event.link } : {}),
    })
  )
  if (r.code !== 200) throw new SendError(`Bark：${r.message}`, false)
  return { detail: "已发送" }
}

/** ntfy 请求头只允许 ASCII，标题用 RFC 2047 编码；正文超过 4096 字节会被当作附件，按中文截断到 1300 字。 */
async function sendNtfy(cfg: ChannelConfig, o: Outbound): Promise<SendResult> {
  const headers: Record<string, string> = {
    Title: `=?UTF-8?B?${Buffer.from(o.event.subject).toString("base64")}?=`,
    Priority: String(Math.min(5, Math.max(1, o.event.importance ?? 3))),
    Tags: "email",
  }
  if (o.event.link) headers.Click = o.event.link
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`
  await request(`${cfg.server.replace(/\/+$/, "")}/${encodeURIComponent(cfg.topic)}`, { method: "POST", headers, body: clip(o.text, 1300) })
  return { detail: "已发送" }
}

export async function sendOnce(c: Channel, o: Outbound): Promise<SendResult> {
  const cfg = readConfig(c)
  switch (c.type as ChannelType) {
    case "telegram":
      return sendTelegram(cfg, o, c.interactive)
    case "onebot":
      return sendOneBot(cfg, o)
    case "webhook":
      return sendWebhook(cfg, o)
    case "dify":
      return sendDify(cfg, o)
    case "coze":
      return sendCoze(cfg, o)
    case "dingtalk":
      return sendDingtalk(cfg, o)
    case "wecom":
      return sendWecom(cfg, o)
    case "feishu":
      return sendFeishu(cfg, o)
    case "bark":
      return sendBark(cfg, o)
    case "ntfy":
      return sendNtfy(cfg, o)
    default:
      throw new SendError(`不支持的通道类型 ${c.type}`, false)
  }
}

const RETRY_DELAYS = [3_000, 15_000]

/** 发送并在网络错误、5xx、429 时重试两次；结果写回通道的最近状态。 */
export async function deliver(c: Channel, o: Outbound, opts: { retry?: boolean } = {}): Promise<SendResult> {
  let last: unknown
  const attempts = opts.retry === false ? 0 : RETRY_DELAYS.length
  for (let i = 0; i <= attempts; i++) {
    try {
      const r = await sendOnce(c, o)
      await db.update(channels).set({ lastError: null, lastUsedAt: new Date() }).where(eq(channels.id, c.id))
      return r
    } catch (e) {
      last = e
      if (e instanceof SendError && !e.retryable) break
      if (i < attempts) await new Promise((r) => setTimeout(r, RETRY_DELAYS[i]))
    }
  }
  const msg = errorText(last)
  await db.update(channels).set({ lastError: msg, lastUsedAt: new Date() }).where(eq(channels.id, c.id))
  throw new SendError(msg, false)
}

export async function listChannels() {
  await ready()
  return db.select().from(channels).orderBy(channels.id)
}

export const SUPPORTED_TYPES = CHANNEL_TYPES.map((d) => d.type) as [ChannelType, ...ChannelType[]]
