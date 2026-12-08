import { eq } from "drizzle-orm"
import { handle, idOf, json } from "@/lib/api"
import { automations, db, ready } from "@/lib/db"
import { enqueueAutomation } from "@/lib/automation/engine"
import { automationInput } from "@/lib/automation/validators"

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/automations/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const body = automationInput.partial().parse(await req.json())
  const [row] = await db.update(automations).set(body).where(eq(automations.id, id)).returning()
  if (!row) return json({ error: "规则不存在" }, { status: 404 })
  enqueueAutomation()
  return json(row)
})

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/automations/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  await db.delete(automations).where(eq(automations.id, id))
  return json({ ok: true })
})
