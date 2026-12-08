import { z } from "zod"
import { handle, json } from "@/lib/api"
import { getAutomationSettings, updateAutomationSettings } from "@/lib/automation/event"

export const GET = handle(async () => json(await getAutomationSettings()))

const patch = z.object({
  publicURL: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]).optional(),
})

export const PUT = handle(async (req: Request) => {
  const body = patch.parse(await req.json())
  return json(await updateAutomationSettings({ ...body, ...(body.publicURL !== undefined ? { publicURL: body.publicURL.replace(/\/+$/, "") } : {}) }))
})
