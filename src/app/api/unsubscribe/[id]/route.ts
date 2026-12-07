import { handle, idOf, json } from "@/lib/api"
import { getJob } from "@/lib/unsubscribe/runner"

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/unsubscribe/[id]">) => {
  const job = await getJob(idOf((await ctx.params).id))
  if (!job) return json({ error: "任务不存在" }, { status: 404 })
  return json(job)
})
