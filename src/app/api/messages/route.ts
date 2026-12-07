import { z } from "zod"
import { CATEGORY_IDS } from "@/lib/categories"
import { handle, json } from "@/lib/api"
import { pushFlags } from "@/lib/mail/client"
import { categoryCounts, listMessages } from "@/lib/queries"
import { db, messages, ready } from "@/lib/db"
import { inArray } from "drizzle-orm"

const filter = z.object({
  accountId: z.coerce.number().int().optional(),
  category: z.enum(CATEGORY_IDS).optional(),
  unread: z.stringbool().optional(),
  flagged: z.stringbool().optional(),
  important: z.stringbool().optional(),
  q: z.string().trim().optional(),
  sender: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().optional(),
})

export const GET = handle(async (req: Request) => {
  const params = Object.fromEntries(new URL(req.url).searchParams)
  const f = filter.parse(params)
  const [list, counts] = await Promise.all([listMessages(f), f.cursor ? null : categoryCounts(f.accountId)])
  return json({ ...list, counts })
})

const bulk = z.object({
  ids: z.array(z.number().int()).min(1).max(500),
  seen: z.boolean().optional(),
  flagged: z.boolean().optional(),
})

export const PATCH = handle(async (req: Request) => {
  await ready()
  const { ids, ...change } = bulk.parse(await req.json())
  await db.update(messages).set(change).where(inArray(messages.id, ids))
  void pushFlags(ids, change)
  return json({ ok: true })
})
