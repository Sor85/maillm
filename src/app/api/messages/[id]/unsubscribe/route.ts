import { handle, idOf, json } from "@/lib/api"
import { startUnsubscribe } from "@/lib/unsubscribe/runner"

export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]/unsubscribe">) => {
  const id = idOf((await ctx.params).id)
  return json(await startUnsubscribe(id), { status: 202 })
})
