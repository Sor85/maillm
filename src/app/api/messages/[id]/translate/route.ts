import { eq } from "drizzle-orm"
import { z } from "zod"
import { db, messages, ready } from "@/lib/db"
import { handle, idOf, json } from "@/lib/api"
import { MAX_TRANSLATE_CHARS, translateStream } from "@/lib/ai/translate"

const body = z.object({
  segments: z
    .array(z.string().max(MAX_TRANSLATE_CHARS))
    .min(1)
    .max(2000)
    .refine((list) => list.reduce((n, s) => n + s.length, 0) <= MAX_TRANSLATE_CHARS, "正文过长"),
  /** 跳过缓存重新翻译 */
  force: z.boolean().default(false),
})

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]/translate">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const { segments, force } = body.parse(await req.json())
  const message = await db.query.messages.findFirst({ where: eq(messages.id, id), columns: { id: true, translation: true } })
  if (!message) return json({ error: "邮件不存在" }, { status: 404 })
  const stream = await translateStream({ messageId: id, cached: force ? null : message.translation, segments, abortSignal: req.signal })
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } })
})
