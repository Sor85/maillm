import { z } from "zod"
import { fail, handle, json } from "@/lib/api"
import { listModels, ModelListError } from "@/lib/ai/models"
import { getAISettings, resolveApiKey } from "@/lib/settings"

// 用表单中尚未保存的服务商、Base URL 和 Key 查询，切换服务商时无需先保存；
// apiKey 省略时沿用已保存或环境变量中的密钥，null 表示表单中已清除密钥
const body = z.object({
  provider: z.enum(["openai", "anthropic", "google", "openai-compatible"]),
  baseURL: z.string().trim().default(""),
  apiKey: z.string().trim().nullable().optional(),
})

export const POST = handle(async (req: Request) => {
  const input = body.parse(await req.json())
  const apiKey = input.apiKey === undefined ? resolveApiKey(await getAISettings()) : (input.apiKey ?? "")
  try {
    return json({ models: await listModels(input.provider, input.baseURL, apiKey) })
  } catch (e) {
    if (e instanceof ModelListError) return fail(e, 400)
    throw e
  }
})
