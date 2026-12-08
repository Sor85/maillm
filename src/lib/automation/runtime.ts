import "server-only"

import crypto from "node:crypto"
import { desc, eq } from "drizzle-orm"
import { accounts, channels, db, messages, ready, type Channel } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { chat, quickAction, type BotReply } from "./bot"
import { allowedIds, clip, deliver, onebotCall, onebotSegments, outboundOf, readConfig, SendError, telegramCall, type ChannelConfig } from "./channels"
import { buildEvent, type MailEvent } from "./event"
import { recordRun } from "./engine"
import { runQQBot } from "./qqbot"
import { notifiedMessage, rememberNotification } from "./sessions"

// ---- Telegram：长轮询接收消息，无需公网地址 ----

interface TgUpdate {
  update_id: number
  message?: { message_id: number; chat: { id: number }; text?: string; reply_to_message?: { message_id: number } }
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: { id: number } } }
}

interface Poller {
  signature: string
  abort: AbortController
}

const g = globalThis as unknown as { __maillmPollers?: Map<number, Poller> }
const pollers = (g.__maillmPollers ??= new Map())

function tgAllowed(cfg: ChannelConfig, chatId: number) {
  return [cfg.chatId, ...allowedIds(cfg.allowedChats)].includes(String(chatId))
}

async function tgReply(cfg: ChannelConfig, chatId: number, r: BotReply, replyTo?: number) {
  const keyboard = r.pending
    ? {
        reply_markup: {
          inline_keyboard: [
            [
              { text: "确认发送", callback_data: "send:0" },
              { text: "取消", callback_data: "cancel:0" },
            ],
          ],
        },
      }
    : {}
  await telegramCall(cfg, "sendMessage", {
    chat_id: chatId,
    text: clip(r.text, 4000),
    link_preview_options: { is_disabled: true },
    ...(replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}),
    ...keyboard,
  })
}

async function tgHandle(channel: Channel, cfg: ChannelConfig, u: TgUpdate) {
  if (u.message?.text) {
    const { chat: c, text, message_id, reply_to_message } = u.message
    if (!tgAllowed(cfg, c.id)) return
    void telegramCall(cfg, "sendChatAction", { chat_id: c.id, action: "typing" }).catch(() => {})
    const messageId = notifiedMessage(channel.id, reply_to_message?.message_id)
    const r = await chat(`tg:${channel.id}:${c.id}`, text, { messageId })
    await tgReply(cfg, c.id, r, message_id)
  }
  const q = u.callback_query
  if (q?.data && q.message) {
    const chatId = q.message.chat.id
    if (!tgAllowed(cfg, chatId)) return
    await telegramCall(cfg, "answerCallbackQuery", { callback_query_id: q.id }).catch(() => {})
    const [action, id] = q.data.split(":")
    const r = await quickAction(`tg:${channel.id}:${chatId}`, action, Number(id))
    await tgReply(cfg, chatId, r, q.message.message_id)
  }
}

async function poll(channel: Channel, abort: AbortSignal) {
  const cfg = readConfig(channel)
  let offset = 0
  while (!abort.aborted) {
    try {
      const updates = await telegramCall<TgUpdate[]>(cfg, "getUpdates", { offset, timeout: 50, allowed_updates: ["message", "callback_query"] }, 60_000)
      for (const u of updates) {
        offset = u.update_id + 1
        void tgHandle(channel, cfg, u).catch((e) => console.error("[maillm] telegram update failed", e))
      }
      if (channel.lastError) {
        channel.lastError = null
        await db.update(channels).set({ lastError: null }).where(eq(channels.id, channel.id))
      }
    } catch (e) {
      if (abort.aborted) return
      const msg = errorText(e)
      channel.lastError = msg
      await db.update(channels).set({ lastError: `接收消息失败：${msg}` }).where(eq(channels.id, channel.id))
      // 409 表示设置了 Webhook 或另有实例在轮询，等待更久再试
      await new Promise((r) => setTimeout(r, /409|Conflict/.test(msg) ? 60_000 : 10_000))
    }
  }
}

/** QQ 官方机器人只按凭据重连，绑定写回配置时不必断开网关。 */
function signatureOf(c: Channel) {
  if (c.type !== "qqbot") return c.config
  const cfg = readConfig(c)
  return `${cfg.appId}:${cfg.appSecret}`
}

/**
 * 按当前通道配置启停接收消息的连接：新增、删除、配置变化后都调用一次。
 * Telegram 开启交互才轮询；QQ 官方机器人发消息也要求网关在线，且绑定依赖收消息，启用即连接。
 */
export async function syncBots() {
  await ready()
  const list = (await db.select().from(channels).where(eq(channels.enabled, true))).filter(
    (c) => (c.type === "telegram" && c.interactive) || c.type === "qqbot"
  )
  const wanted = new Map(list.map((c) => [c.id, c]))
  for (const [id, p] of pollers) {
    const c = wanted.get(id)
    if (!c || signatureOf(c) !== p.signature) {
      p.abort.abort()
      pollers.delete(id)
    }
  }
  for (const c of list) {
    if (pollers.has(c.id)) continue
    const abort = new AbortController()
    pollers.set(c.id, { signature: signatureOf(c), abort })
    void (c.type === "qqbot" ? runQQBot(c, abort.signal) : poll(c, abort.signal))
  }
}

// ---- OneBot v11：接收 HTTP 上报事件 ----

type Segment = { type: string; data: Record<string, string | number> }

interface OneBotEvent {
  post_type?: string
  message_type?: "private" | "group"
  user_id?: number
  group_id?: number
  self_id?: number
  message_id?: number
  message?: Segment[] | string
  raw_message?: string
}

/** 字符串格式的消息按 CQ 码解析出 at 与 reply，其余视为文本。 */
function segmentsOf(e: OneBotEvent): Segment[] {
  if (Array.isArray(e.message)) return e.message
  const raw = e.message ?? e.raw_message ?? ""
  const out: Segment[] = []
  const re = /\[CQ:(\w+)((?:,[^\]]*)?)\]/g
  let last = 0
  for (const m of raw.matchAll(re)) {
    if (m.index > last) out.push({ type: "text", data: { text: raw.slice(last, m.index) } })
    const data: Record<string, string> = {}
    for (const kv of m[2].split(",").filter(Boolean)) {
      const i = kv.indexOf("=")
      data[kv.slice(0, i)] = kv.slice(i + 1)
    }
    out.push({ type: m[1], data })
    last = m.index + m[0].length
  }
  if (last < raw.length) out.push({ type: "text", data: { text: raw.slice(last) } })
  return out
}

/** 校验上报来源：配置了 secret 时校验 X-Signature（HMAC-SHA1），否则校验 Access Token。 */
export function verifyOneBot(cfg: ChannelConfig, body: string, headers: Headers, url: URL) {
  if (cfg.secret) {
    const sig = headers.get("x-signature") ?? ""
    const expected = `sha1=${crypto.createHmac("sha1", cfg.secret).update(body).digest("hex")}`
    return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  }
  if (cfg.accessToken) {
    const token = headers.get("authorization")?.replace(/^(Bearer|Token)\s+/i, "") ?? url.searchParams.get("access_token") ?? ""
    return token.length === cfg.accessToken.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(cfg.accessToken))
  }
  return false
}

export async function handleOneBot(channel: Channel, e: OneBotEvent) {
  if (e.post_type !== "message" || !e.user_id) return
  const cfg = readConfig(channel)
  if (!allowedIds(cfg.allowedUsers).includes(String(e.user_id))) return
  const segs = segmentsOf(e)
  const group = e.message_type === "group"
  // 群聊中只响应 @ 本机器人的消息
  if (group && !segs.some((s) => s.type === "at" && String(s.data.qq) === String(e.self_id))) return
  const text = segs
    .filter((s) => s.type === "text")
    .map((s) => String(s.data.text))
    .join("")
    .trim()
  const replyId = segs.find((s) => s.type === "reply")?.data.id
  const key = `qq:${channel.id}:${group ? `g${e.group_id}` : `u${e.user_id}`}`
  const r = await chat(key, text, { messageId: notifiedMessage(channel.id, replyId) })
  await onebotCall(cfg, "send_msg", {
    message_type: group ? "group" : "private",
    [group ? "group_id" : "user_id"]: group ? e.group_id : e.user_id,
    message: [...(e.message_id ? [{ type: "reply", data: { id: String(e.message_id) } }] : []), ...onebotSegments(clip(r.text, 3000))],
  })
}

// ---- 通道测试 ----

const SAMPLE: MailEvent = {
  event: "mail.test",
  messageId: 0,
  subject: "MailLM 测试消息",
  from: "MailLM <test@maillm.local>",
  fromName: "MailLM",
  fromAddress: "test@maillm.local",
  source: "MailLM",
  account: "",
  accountEmail: "",
  summary: "这是一条测试消息，用于确认通道配置可用。",
  keyPoints: [],
  importance: 3,
  category: "",
  categoryId: null,
  isAd: false,
  date: new Date().toLocaleString("zh-CN", { hour12: false }),
  snippet: "",
  body: "",
  link: "",
  rule: "通道测试",
  reason: "",
}

/** 用最近一封邮件（没有邮件时用示例内容）向通道发送一次，不重试。 */
export async function testChannel(c: Channel, template = "") {
  await ready()
  const m = await db.query.messages.findFirst({ orderBy: desc(messages.date) })
  let event: MailEvent
  if (m) {
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, m.accountId), columns: { name: true, email: true } })
    event = await buildEvent(m, account, { rule: "通道测试", test: true })
  } else {
    event = { ...SAMPLE, date: new Date().toLocaleString("zh-CN", { hour12: false }) }
  }
  try {
    const r = await deliver(c, outboundOf(event, template), { retry: false })
    if (m && r.platformMessageId) rememberNotification(c.id, r.platformMessageId, m.id)
    await recordRun({ channelId: c.id, kind: "test", status: "success", detail: r.detail })
    return { ok: true, detail: r.detail }
  } catch (e) {
    const detail = e instanceof SendError ? e.message : errorText(e)
    await recordRun({ channelId: c.id, kind: "test", status: "failed", detail })
    return { ok: false, detail }
  }
}
