import { eq } from "drizzle-orm"
import { z } from "zod"
import { handle, idOf, json } from "@/lib/api"
import { channels, db, ready } from "@/lib/db"
import { testChannel } from "@/lib/automation/runtime"

const body = z.object({ template: z.string().max(4000).default("") })

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]/test">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const c = await db.query.channels.findFirst({ where: eq(channels.id, id) })
  if (!c) return json({ error: "通道不存在" }, { status: 404 })
  const { template } = body.parse(await req.json().catch(() => ({})))
  return json(await testChannel(c, template))
})
