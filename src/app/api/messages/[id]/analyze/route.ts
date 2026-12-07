import { handle, idOf, json } from "@/lib/api"
import { analyzeOne } from "@/lib/ai/queue"

export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]/analyze">) => {
  const id = idOf((await ctx.params).id)
  return json(await analyzeOne(id))
})
