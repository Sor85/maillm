import "server-only"

import type { ModelMessage } from "ai"

/**
 * bot 会话的内存状态：对话历史、待确认的回复草稿、通知消息与邮件的对应关系。
 * 均为短期状态，进程重启后丢失不影响功能，不落库。
 */

export interface PendingReply {
  messageId: number
  to: string
  subject: string
  text: string
  createdAt: number
}

interface Session {
  history: ModelMessage[]
  /** 最近一次对话涉及的邮件，用户说「这封」时作为默认对象 */
  focus: number | null
  pending: PendingReply | null
  updatedAt: number
}

const HISTORY_LIMIT = 16
const SESSION_TTL = 2 * 3600_000
const PENDING_TTL = 30 * 60_000
const NOTIFY_LIMIT = 500

const g = globalThis as unknown as {
  __maillmBotSessions?: Map<string, Session>
  __maillmNotifications?: Map<string, number>
  __maillmInbound?: Map<string, InboundRef>
}
const sessions = (g.__maillmBotSessions ??= new Map())
const notifications = (g.__maillmNotifications ??= new Map())

export function session(key: string): Session {
  const now = Date.now()
  for (const [k, s] of sessions) if (now - s.updatedAt > SESSION_TTL) sessions.delete(k)
  let s = sessions.get(key)
  if (!s) {
    s = { history: [], focus: null, pending: null, updatedAt: now }
    sessions.set(key, s)
  }
  if (s.pending && now - s.pending.createdAt > PENDING_TTL) s.pending = null
  s.updatedAt = now
  return s
}

export function pushHistory(s: Session, items: ModelMessage[]) {
  s.history.push(...items)
  // 截断时从用户消息处开始，避免历史以孤立的工具结果开头
  if (s.history.length > HISTORY_LIMIT) {
    let start = s.history.length - HISTORY_LIMIT
    while (start < s.history.length && s.history[start].role !== "user") start++
    s.history = s.history.slice(start)
  }
}

export function resetSession(key: string) {
  sessions.delete(key)
}

/** 记录通知消息对应的邮件，用户回复这条通知时可直接定位邮件。 */
export function rememberNotification(channelId: number, platformMessageId: string, messageId: number) {
  const key = `${channelId}:${platformMessageId}`
  notifications.delete(key)
  notifications.set(key, messageId)
  while (notifications.size > NOTIFY_LIMIT) notifications.delete(notifications.keys().next().value!)
}

export function notifiedMessage(channelId: number, platformMessageId: string | number | undefined) {
  if (platformMessageId === undefined) return null
  return notifications.get(`${channelId}:${platformMessageId}`) ?? null
}

/** 平台要求被动回复携带的最近一条用户消息，主动推送被拒绝时借它补发。 */
export interface InboundRef {
  msgId: string
  at: number
  /** 已用的 msg_seq，同一条消息的多次回复需递增 */
  seq: number
}

const inbound = (g.__maillmInbound ??= new Map())

export function rememberInbound(channelId: number, target: string, msgId: string) {
  inbound.set(`${channelId}:${target}`, { msgId, at: Date.now(), seq: 0 })
}

export function lastInbound(channelId: number, target: string) {
  return inbound.get(`${channelId}:${target}`) ?? null
}
