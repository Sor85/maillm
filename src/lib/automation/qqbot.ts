import "server-only"

import { eq } from "drizzle-orm"
import { channels, db, type Channel } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { chat } from "./bot"
import { allowedIds, qqCall, qqSend, qqToken, readConfig, writeConfig, type ChannelConfig } from "./channels"
import { lastInbound, notifiedMessage, rememberInbound } from "./sessions"

/**
 * QQ 官方机器人：以 WebSocket 网关接收单聊与群 @ 消息，无需公网地址。
 * 平台不提供 QQ 号到 openid 的查询，通知目标与可交互的用户都靠「/bind 口令」从消息事件中取得。
 */

// GROUP_AND_C2C_EVENT
const INTENTS = 1 << 25

interface Dispatch {
  op: number
  s?: number
  t?: string
  id?: string
  d?: unknown
}

interface QQMessage {
  id: string
  content?: string
  group_openid?: string
  author?: { user_openid?: string; member_openid?: string }
  message_scene?: { ext?: string[] }
}

const BIND = /^\/?(bind|绑定)\s+(\S+)$/i

async function setError(channel: Channel, msg: string | null) {
  if (channel.lastError === msg) return
  channel.lastError = msg
  await db.update(channels).set({ lastError: msg }).where(eq(channels.id, channel.id))
}

async function handleMessage(channelId: number, group: boolean, m: QQMessage) {
  // 每次重新读取通道，绑定后的目标与名单立即生效
  const channel = await db.query.channels.findFirst({ where: eq(channels.id, channelId) })
  if (!channel?.enabled) return
  const cfg = readConfig(channel)
  const sender = (group ? m.author?.member_openid : m.author?.user_openid) ?? ""
  const openid = group ? (m.group_openid ?? "") : sender
  if (!sender || !openid) return
  const type = group ? "group" : "user"
  const target = `${type}:${openid}`
  rememberInbound(channelId, target, m.id)
  const reply = (text: string) => qqSend(cfg, type, openid, text, lastInbound(channelId, target) ?? undefined)
  const text = (m.content ?? "").trim()

  const bind = text.match(BIND)
  if (bind) {
    if (!cfg.bindCode || bind[2] !== cfg.bindCode) return reply("绑定口令不正确。")
    const next: ChannelConfig = { ...cfg, targetType: type, targetId: openid, allowedUsers: [...new Set([...allowedIds(cfg.allowedUsers), sender])].join(",") }
    await db.update(channels).set({ config: writeConfig(next) }).where(eq(channels.id, channelId))
    return reply(`已绑定，邮件通知将发送到${group ? "本群" : "这里"}。${channel.interactive ? "可直接提问查询邮件，发送 /help 查看用法。" : ""}`)
  }
  if (!allowedIds(cfg.allowedUsers).includes(sender)) return reply("尚未绑定。发送「/bind 绑定口令」后可接收邮件通知。")
  if (!channel.interactive) return

  const ref = m.message_scene?.ext?.find((e) => e.startsWith("ref_msg_idx="))?.slice("ref_msg_idx=".length)
  const r = await chat(`qqbot:${channelId}:${target}`, text, { messageId: notifiedMessage(channelId, ref) })
  await reply(r.text)
}

interface GatewayState {
  url?: string
  session?: string
  seq: number | null
}

/** 连接一次网关直到断开；平台要求重连（op 7 / op 9）或已进入 READY 后断开视为正常，其余视为连接失败。 */
function connect(channel: Channel, cfg: ChannelConfig, url: string, state: GatewayState, abort: AbortSignal) {
  return new Promise<boolean>((resolve, reject) => {
    const ws = new WebSocket(url)
    let heartbeat: NodeJS.Timeout | undefined
    let ready = false
    let restart = false
    const send = (op: number, d: unknown) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ op, d }))
    const stop = () => ws.close(1000)
    abort.addEventListener("abort", stop, { once: true })

    ws.addEventListener("message", (ev) => {
      let p: Dispatch
      try {
        p = JSON.parse(String(ev.data)) as Dispatch
      } catch {
        return
      }
      if (typeof p.s === "number") state.seq = p.s
      switch (p.op) {
        case 10: {
          const interval = (p.d as { heartbeat_interval?: number })?.heartbeat_interval ?? 45_000
          heartbeat = setInterval(() => send(1, state.seq), interval)
          void qqToken(cfg)
            .then((token) =>
              state.session
                ? send(6, { token: `QQBot ${token}`, session_id: state.session, seq: state.seq })
                : send(2, { token: `QQBot ${token}`, intents: INTENTS, shard: [0, 1], properties: {} })
            )
            .catch((e) => {
              reject(e)
              stop()
            })
          break
        }
        case 7:
          restart = true
          ws.close(4000)
          break
        case 9:
          // 会话无法恢复，下次重新 Identify
          state.session = undefined
          state.seq = null
          restart = true
          ws.close(4000)
          break
        case 0:
          if (p.t === "READY") state.session = (p.d as { session_id?: string })?.session_id
          if (p.t === "READY" || p.t === "RESUMED") {
            ready = true
            void setError(channel, null)
          }
          if (p.t === "C2C_MESSAGE_CREATE" || p.t === "GROUP_AT_MESSAGE_CREATE") {
            void handleMessage(channel.id, p.t === "GROUP_AT_MESSAGE_CREATE", p.d as QQMessage).catch((e) => console.error("[maillm] qqbot message failed", e))
          }
          break
      }
    })
    ws.addEventListener("close", (ev) => {
      clearInterval(heartbeat)
      abort.removeEventListener("abort", stop)
      if (abort.aborted || ready || restart) resolve(ready)
      else reject(new Error(`网关连接已关闭（${ev.code}${ev.reason ? ` ${ev.reason}` : ""}）`))
    })
    ws.addEventListener("error", () => {})
  })
}

const sleep = (ms: number, abort: AbortSignal) =>
  new Promise<void>((r) => {
    const t = setTimeout(r, ms)
    abort.addEventListener("abort", () => (clearTimeout(t), r()), { once: true })
  })

/** 保持网关在线：断线后恢复会话，连接失败时按间隔重试并把错误写到通道上。 */
export async function runQQBot(channel: Channel, abort: AbortSignal) {
  const cfg = readConfig(channel)
  const state: GatewayState = { seq: null }
  while (!abort.aborted) {
    try {
      // 获取接入点限频 2 次/分钟，成功后复用
      state.url ??= (await qqCall<{ url: string }>(cfg, "/gateway")).url
      await connect(channel, cfg, state.url, state, abort)
      await sleep(1_000, abort)
    } catch (e) {
      if (abort.aborted) return
      state.url = undefined
      await setError(channel, `接收消息失败：${errorText(e)}`)
      await sleep(30_000, abort)
    }
  }
}
