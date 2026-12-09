import { z } from "zod"
import { handle, idOf, json } from "@/lib/api"
import { updateAttention } from "@/lib/ai/attention"

// 推迟时间由浏览器按本地时区计算（如次日 9 点）后传入
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("done") }),
  z.object({ action: z.literal("undo") }),
  z.object({ action: z.literal("snooze"), until: z.number().int().positive() }),
  z.object({ action: z.literal("unsnooze") }),
])

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/attention/[id]">) => {
  await updateAttention(idOf((await ctx.params).id), body.parse(await req.json()))
  return json({ ok: true })
})
