import { eq } from "drizzle-orm"
import { handle, idOf, json } from "@/lib/api"
import { automations, channels, db, ready } from "@/lib/db"
import { channelDef, type ChannelType } from "@/lib/automation/channel-types"
import { mergeConfig, publicChannel, readConfig, writeConfig } from "@/lib/automation/channels"
import { syncBots } from "@/lib/automation/runtime"
import { channelInput } from "@/lib/automation/validators"

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/channels/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const current = await db.query.channels.findFirst({ where: eq(channels.id, id) })
  if (!current) return json({ error: "通道不存在" }, { status: 404 })
  const body = channelInput.partial().parse(await req.json())
  const set: Partial<typeof channels.$inferInsert> = {}
  if (body.name !== undefined) set.name = body.name
  if (body.enabled !== undefined) set.enabled = body.enabled
  if (body.interactive !== undefined) set.interactive = !!channelDef(current.type)?.interactive && body.interactive
  if (body.config !== undefined) set.config = writeConfig(mergeConfig(current.type as ChannelType, readConfig(current), body.config))
  const [row] = await db.update(channels).set(set).where(eq(channels.id, id)).returning()
  await syncBots()
  return json(publicChannel(row))
})

/** 删除通道时从各规则的通道列表中移除。 */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/channels/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const rules = await db.select().from(automations)
  for (const r of rules) {
    if (r.channelIds.includes(id)) await db.update(automations).set({ channelIds: r.channelIds.filter((c) => c !== id) }).where(eq(automations.id, r.id))
  }
  await db.delete(channels).where(eq(channels.id, id))
  await syncBots()
  return json({ ok: true })
})
