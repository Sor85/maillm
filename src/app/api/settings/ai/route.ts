import { z } from "zod"
import { handle, json } from "@/lib/api"
import { enqueueAnalysis, resetForReanalysis } from "@/lib/ai/queue"
import { getPublicAISettings, updateAISettings } from "@/lib/settings"

export const GET = handle(async () => json(await getPublicAISettings()))

const patch = z.object({
  provider: z.enum(["openai", "anthropic", "google", "openai-compatible"]).optional(),
  baseURL: z.string().trim().optional(),
  apiKey: z.string().nullable().optional(),
  model: z.string().trim().optional(),
  agentModel: z.string().trim().optional(),
  autoAnalyze: z.boolean().optional(),
  agentVision: z.boolean().optional(),
  language: z.string().trim().min(1).optional(),
  translateLanguage: z.string().trim().min(1).optional(),
  retryFailed: z.boolean().optional(),
})

export const PUT = handle(async (req: Request) => {
  const { apiKey, retryFailed, ...rest } = patch.parse(await req.json())
  await updateAISettings({ ...rest, ...(apiKey !== undefined ? { apiKeyPlain: apiKey } : {}) })
  if (retryFailed) await resetForReanalysis()
  else enqueueAnalysis()
  return json(await getPublicAISettings())
})
