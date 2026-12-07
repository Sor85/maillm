import "server-only"

import type { AIProvider } from "@/lib/settings"

export interface ModelOption {
  id: string
  /** 服务商提供的展示名，与 id 相同时省略 */
  label?: string
}

const DEFAULT_BASE: Record<Exclude<AIProvider, "openai-compatible">, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
}

// OpenAI 官方列表包含嵌入、语音、图像等模型，这些模型无法用于文本生成
const OPENAI_NON_CHAT = /embedding|whisper|tts|dall-e|davinci|babbage|moderation|transcribe|audio|realtime|image|search|^sora/i

export class ModelListError extends Error {}

async function getJSON(url: string, headers: Record<string, string>) {
  let res: Response
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: "no-store" })
  } catch (e) {
    const timeout = (e as Error).name === "TimeoutError"
    throw new ModelListError(timeout ? "请求模型列表超时，检查 Base URL 与网络" : `无法连接到 ${new URL(url).host}，检查 Base URL 与网络`)
  }
  if (res.status === 401 || res.status === 403) throw new ModelListError("API Key 无效或没有权限读取模型列表")
  if (res.status === 404) throw new ModelListError("该服务未提供模型列表接口，请手动填写模型 ID")
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 200)
    throw new ModelListError(`获取模型列表失败（${res.status}）${body ? `：${body}` : ""}`)
  }
  try {
    return await res.json()
  } catch {
    throw new ModelListError("模型列表接口返回的不是 JSON，检查 Base URL 是否以 /v1 结尾")
  }
}

/** 向服务商查询可用模型。baseURL 为空时使用官方地址。 */
export async function listModels(provider: AIProvider, baseURL: string, apiKey: string): Promise<ModelOption[]> {
  if (!apiKey) throw new ModelListError("需要先填写 API Key")
  const base = (baseURL || (provider === "openai-compatible" ? "" : DEFAULT_BASE[provider])).replace(/\/+$/, "")
  if (!base) throw new ModelListError("需要先填写 Base URL")

  let models: ModelOption[] = []
  switch (provider) {
    case "openai":
    case "openai-compatible": {
      const data = (await getJSON(`${base}/models`, { Authorization: `Bearer ${apiKey}` })) as { data?: { id: string }[] }
      models = (data.data ?? []).map((m) => ({ id: m.id }))
      if (provider === "openai" && !baseURL) models = models.filter((m) => !OPENAI_NON_CHAT.test(m.id))
      break
    }
    case "anthropic": {
      // 列表分页返回，按 after_id 翻页直到 has_more 为 false
      let after: string | undefined
      for (let page = 0; page < 10; page++) {
        const url = `${base}/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ""}`
        const data = (await getJSON(url, { "x-api-key": apiKey, "anthropic-version": "2023-06-01" })) as {
          data?: { id: string; display_name?: string }[]
          has_more?: boolean
          last_id?: string
        }
        models.push(...(data.data ?? []).map((m) => ({ id: m.id, label: m.display_name })))
        if (!data.has_more || !data.last_id) break
        after = data.last_id
      }
      // Anthropic 按发布时间倒序返回，保留原顺序让新模型排在前面
      return dedupe(models)
    }
    case "google": {
      let token: string | undefined
      for (let page = 0; page < 10; page++) {
        const url = `${base}/models?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`
        const data = (await getJSON(url, { "x-goog-api-key": apiKey })) as {
          models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[]
          nextPageToken?: string
        }
        models.push(
          ...(data.models ?? [])
            .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
            .map((m) => ({ id: m.name.replace(/^models\//, ""), label: m.displayName }))
        )
        if (!data.nextPageToken) break
        token = data.nextPageToken
      }
      break
    }
  }
  return dedupe(models).sort((a, b) => a.id.localeCompare(b.id))
}

function dedupe(models: ModelOption[]) {
  const seen = new Set<string>()
  return models
    .filter((m) => m.id && !seen.has(m.id) && seen.add(m.id))
    .map((m) => (m.label && m.label !== m.id ? m : { id: m.id }))
}
