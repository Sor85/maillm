import "server-only"

import { eq } from "drizzle-orm"
import { decrypt, encrypt } from "@/lib/crypto"
import { db, ready, settings } from "@/lib/db"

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
