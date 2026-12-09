import "server-only"

import { eq } from "drizzle-orm"
import { decrypt, encrypt } from "@/lib/crypto"
import { db, ready, settings } from "@/lib/db"
import type { RemoteImageMode } from "@/lib/mail/trust"

export type AIProvider = "openai" | "anthropic" | "google" | "openai-compatible"

export interface AISettings {
  provider: AIProvider
  baseURL: string
  /** 加密后的 API Key；空字符串表示使用环境变量 */
  apiKey: string
  model: string
  /** 退订浏览器 Agent 使用的模型，留空则沿用 model */
  agentModel: string
  autoAnalyze: boolean
  /** 退订 Agent 是否把页面截图发给模型（需要模型支持图片输入） */
  agentVision: boolean
  language: string
  /** 邮件翻译的目标语言 */
  translateLanguage: string
}

const ENV_PROVIDER = (process.env.AI_PROVIDER as AIProvider | undefined) ?? "openai-compatible"

export const DEFAULT_AI: AISettings = {
  provider: ENV_PROVIDER,
  baseURL: process.env.AI_BASE_URL ?? "",
  apiKey: "",
  model: process.env.AI_MODEL ?? "",
  agentModel: process.env.AI_AGENT_MODEL ?? "",
  autoAnalyze: true,
  agentVision: false,
  language: "简体中文",
  translateLanguage: "简体中文",
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  await ready()
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) })
  return row?.value as T | undefined
}

export async function setSetting<T>(key: string, value: T) {
  await ready()
  await db
    .insert(settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } })
}

export async function getAISettings(): Promise<AISettings> {
  const stored = await getSetting<Partial<AISettings>>("ai")
  return { ...DEFAULT_AI, ...stored }
}

export function resolveApiKey(s: AISettings) {
  if (s.apiKey) return decrypt(s.apiKey)
  return process.env.AI_API_KEY ?? ""
}

/** 返回给前端的安全视图：不包含密钥本身。 */
export async function getPublicAISettings() {
  const s = await getAISettings()
  const { apiKey, ...rest } = s
  return {
    ...rest,
    hasApiKey: !!apiKey || !!process.env.AI_API_KEY,
    apiKeySource: apiKey ? "stored" : process.env.AI_API_KEY ? "env" : "none",
    configured: !!s.model && (!!apiKey || !!process.env.AI_API_KEY),
  }
}

export async function updateAISettings(patch: Partial<AISettings> & { apiKeyPlain?: string | null }) {
  const current = await getAISettings()
  const { apiKeyPlain, ...rest } = patch
  const next: AISettings = { ...current, ...rest }
  if (apiKeyPlain !== undefined) next.apiKey = apiKeyPlain ? encrypt(apiKeyPlain) : ""
  await setSetting("ai", next)
  return next
}

export interface MailSettings {
  remoteImages: RemoteImageMode
  /** 可信发件人：完整地址或域名，域名同时匹配子域名 */
  trustedSenders: string[]
}

export const DEFAULT_MAIL: MailSettings = { remoteImages: "block", trustedSenders: [] }

export async function getMailSettings(): Promise<MailSettings> {
  const stored = await getSetting<Partial<MailSettings>>("mail")
  return { ...DEFAULT_MAIL, ...stored }
}

export async function updateMailSettings(patch: Partial<MailSettings>) {
  const next = { ...(await getMailSettings()), ...patch }
  await setSetting("mail", next)
  return next
}

// 每个邮箱可单独设置同步间隔与数量，未设置时使用环境变量给出的默认值
export const DEFAULT_SYNC = {
  /** 自动同步间隔（分钟），0 关闭自动同步 */
  intervalMinutes: Number(process.env.MAILLM_SYNC_INTERVAL_MINUTES ?? 5),
  /** 同步收件箱最近的邮件数：首次同步拉取这么多，调大后补拉更早的邮件 */
  limit: Number(process.env.MAILLM_FIRST_SYNC_LIMIT ?? 200),
}

export function syncOf(a: { syncInterval: number | null; syncLimit: number | null }) {
  return { intervalMinutes: a.syncInterval ?? DEFAULT_SYNC.intervalMinutes, limit: a.syncLimit ?? DEFAULT_SYNC.limit }
}

// 通过本应用发信的收件人地址，用于判定往来联系人；只保留最近的若干个
const CONTACTS_LIMIT = 2000

export async function getContacts() {
  return (await getSetting<string[]>("contacts")) ?? []
}

export async function addContacts(addresses: string[]) {
  if (!addresses.length) return
  const current = await getContacts()
  const next = [...new Set([...addresses, ...current])].slice(0, CONTACTS_LIMIT)
  await setSetting("contacts", next)
}
