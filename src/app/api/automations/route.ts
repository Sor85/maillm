import { desc } from "drizzle-orm"
import { handle, json } from "@/lib/api"
import { automations, db, ready } from "@/lib/db"
import { enqueueAutomation } from "@/lib/automation/engine"
import { automationInput } from "@/lib/automation/validators"

export const GET = handle(async () => {
  await ready()
  return json(await db.select().from(automations).orderBy(desc(automations.createdAt)))
})

export const POST = handle(async (req: Request) => {
  await ready()
  const body = automationInput.parse(await req.json())
  const [row] = await db.insert(automations).values(body).returning()
  enqueueAutomation()
  return json(row)
})
