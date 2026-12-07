import { z } from "zod"
import { handle, json } from "@/lib/api"
import { syncAccount, syncAll } from "@/lib/mail/client"

export const POST = handle(async (req: Request) => {
  const body = z.object({ accountId: z.number().int().optional() }).parse(await req.json().catch(() => ({})))
  if (body.accountId) return json([{ accountId: body.accountId, ...(await syncAccount(body.accountId)), ok: true }])
  return json(await syncAll())
})
