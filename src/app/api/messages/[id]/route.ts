import { eq } from "drizzle-orm"
import { z } from "zod"
import { accounts, db, messages, ready, unsubscribeJobs } from "@/lib/db"
import { handle, idOf, json } from "@/lib/api"
import { pushFlags } from "@/lib/mail/client"
import { remoteImagePolicy } from "@/lib/mail/trust-server"
import { unsubscribeMethods } from "@/lib/unsubscribe/parse"
import { desc } from "drizzle-orm"

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/messages/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const m = await db.query.messages.findFirst({ where: eq(messages.id, id) })
  if (!m) return json({ error: "邮件不存在" }, { status: 404 })
  const account = await db.query.accounts.findFirst({
    where: eq(accounts.id, m.accountId),
    columns: { id: true, name: true, email: true, color: true },
  })
  const job = await db.query.unsubscribeJobs.findFirst({
    where: eq(unsubscribeJobs.senderAddress, m.fromAddress),
    orderBy: desc(unsubscribeJobs.createdAt),
  })
  const senderCount = await db.$count(messages, eq(messages.fromAddress, m.fromAddress))
  return json({
    ...m,
    account,
    senderCount,
    unsubscribeMethods: unsubscribeMethods(m.unsubscribe),
    unsubscribeJob: job ?? null,
    remoteImages: await remoteImagePolicy(m),
  })
})

const patch = z.object({
  seen: z.boolean().optional(),
  flagged: z.boolean().optional(),
  actionItemDone: z.object({ index: z.number().int(), done: z.boolean() }).optional(),
})

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const body = patch.parse(await req.json())
  const m = await db.query.messages.findFirst({ where: eq(messages.id, id) })
  if (!m) return json({ error: "邮件不存在" }, { status: 404 })
  const set: Partial<typeof messages.$inferInsert> = {}
  if (body.seen !== undefined) set.seen = body.seen
  if (body.flagged !== undefined) set.flagged = body.flagged
  if (body.actionItemDone && m.actionItems?.[body.actionItemDone.index]) {
    set.actionItems = m.actionItems.map((a, i) => (i === body.actionItemDone!.index ? { ...a, done: body.actionItemDone!.done } : a))
  }
  if (Object.keys(set).length) await db.update(messages).set(set).where(eq(messages.id, id))
  if (body.seen !== undefined || body.flagged !== undefined) void pushFlags([id], { seen: body.seen, flagged: body.flagged })
  return json({ ok: true })
})
