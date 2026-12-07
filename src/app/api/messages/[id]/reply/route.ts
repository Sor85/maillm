import { createTextStreamResponse, toTextStream } from "ai"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { accounts, db, messages, ready } from "@/lib/db"
import { handle, idOf, json } from "@/lib/api"
import { REPLY_TONES, streamReply, type ReplyTone } from "@/lib/ai/reply"

const body = z.object({
  tone: z.enum(Object.keys(REPLY_TONES) as [ReplyTone, ...ReplyTone[]]).default("friendly"),
  intent: z.string().max(2000).optional(),
  draft: z.string().max(10000).optional(),
})

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]/reply">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const input = body.parse(await req.json())
  const message = await db.query.messages.findFirst({ where: eq(messages.id, id) })
  if (!message) return json({ error: "邮件不存在" }, { status: 404 })
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, message.accountId) })
  if (!account) return json({ error: "账户不存在" }, { status: 404 })
  const result = await streamReply({ message, account, ...input, abortSignal: req.signal })
  return createTextStreamResponse({ stream: toTextStream({ stream: result.stream }) })
})
