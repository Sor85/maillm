import { z } from "zod"
import { handle, json } from "@/lib/api"
import { AINotConfiguredError } from "@/lib/ai/model"
import { analysisOverview, enqueueAnalysis, resetForReanalysis } from "@/lib/ai/queue"

export const GET = handle(async () => json(await analysisOverview()))

const body = z.object({ retryFailed: z.boolean().optional() })

/** 手动继续分析待分析邮件；retryFailed 时先把失败邮件恢复为待分析。不受自动分析开关限制。 */
export const POST = handle(async (req: Request) => {
  const { retryFailed } = body.parse(await req.json().catch(() => ({})))
  const before = await analysisOverview()
  if (!before.configured) throw new AINotConfiguredError()
  if (retryFailed) await resetForReanalysis(undefined, { manual: true })
  else enqueueAnalysis({ manual: true })
  return json(await analysisOverview())
})
