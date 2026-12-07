import "server-only"

import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogle } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { getAISettings, resolveApiKey, type AISettings } from "@/lib/settings"

export class AINotConfiguredError extends Error {
  constructor() {
    super("AI 服务尚未配置：请在 设置 → AI 中填写模型与 API Key")
  }
}

export function buildModel(s: AISettings, modelId = s.model) {
  const apiKey = resolveApiKey(s)
  if (!modelId || !apiKey) throw new AINotConfiguredError()
  const baseURL = s.baseURL || undefined
  switch (s.provider) {
    case "openai":
      return createOpenAI({ apiKey, baseURL })(modelId)
    case "anthropic":
      return createAnthropic({ apiKey, baseURL })(modelId)
    case "google":
      return createGoogle({ apiKey, baseURL })(modelId)
    case "openai-compatible":
      if (!baseURL) throw new AINotConfiguredError()
      return createOpenAICompatible({ name: "custom", apiKey, baseURL, includeUsage: true })(modelId)
  }
}

export async function getModel(kind: "default" | "agent" = "default") {
  const s = await getAISettings()
  const id = kind === "agent" ? s.agentModel || s.model : s.model
  return { model: buildModel(s, id), settings: s }
}
