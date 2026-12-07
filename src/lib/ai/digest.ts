import "server-only"

import { and, desc, eq, gte } from "drizzle-orm"
import { z } from "zod"
import { CATEGORY_IDS } from "@/lib/categories"
import { db, messages, ready } from "@/lib/db"
import { getSetting, setSetting } from "@/lib/settings"
import { getModel } from "./model"
import { generateStructured } from "./structured"

export const digestSchema = z.object({
  headline: z.string().describe("一句话概括这段时间收件箱的整体情况，不超过 40 字"),
  mood: z.enum(["calm", "busy", "urgent"]).describe("整体状态：calm 平静 / busy 繁忙 / urgent 有紧急事项"),
  highlights: z
    .array(
      z.object({
        messageId: z.number().int().describe("对应邮件的 id"),
        title: z.string().describe("不超过 20 字的标题"),
        reason: z.string().describe("为什么值得关注，不超过 40 字"),
        category: z.enum(CATEGORY_IDS),
      })
    )
    .max(5),
  todos: z
    .array(z.object({ text: z.string(), messageId: z.number().int().nullable(), due: z.string().nullable() }))
    .max(6),
  skippable: z.number().int().describe("可以直接忽略的邮件数量（广告、无需处理的通知）"),
})

export type Digest = z.infer<typeof digestSchema> & {
  generatedAt: number
  windowHours: number
  messageCount: number
}

export async function getCachedDigest() {
  return getSetting<Digest>("digest")
}

export async function generateDigest(windowHours = 48): Promise<Digest> {
  await ready()
  const since = new Date(Date.now() - windowHours * 3600_000)
  const rows = await db
    .select({
      id: messages.id,
      subject: messages.subject,
      from: messages.fromAddress,
      sourceName: messages.sourceName,
      category: messages.category,
      summary: messages.summary,
      importance: messages.importance,
      actionItems: messages.actionItems,
      seen: messages.seen,
      date: messages.date,
    })
    .from(messages)
    .where(and(gte(messages.date, since), eq(messages.aiStatus, "done")))
    .orderBy(desc(messages.importance), desc(messages.date))
    .limit(60)

  if (!rows.length) {
    const empty: Digest = {
      headline: `过去 ${windowHours} 小时没有新的已分析邮件`,
      mood: "calm",
      highlights: [],
      todos: [],
      skippable: 0,
      generatedAt: Date.now(),
      windowHours,
      messageCount: 0,
    }
    await setSetting("digest", empty)
    return empty
  }

  const { model, settings } = await getModel()
  const ids = new Set(rows.map((r) => r.id))
  const result = await generateStructured({
    model,
    schema: digestSchema,
    instructions: [
      `你是收件箱简报助手，基于邮件的 AI 分析结果生成简报，文字使用${settings.language}。`,
      "highlights 只挑选真正需要关注的邮件（重要、紧急、有截止时间或需要回复），按优先级排序；营销广告不进入 highlights。",
      "todos 合并去重各邮件的行动项。messageId 必须来自给定列表。",
    ].join("\n"),
    prompt: JSON.stringify(
      rows.map((r) => ({
        id: r.id,
        from: r.sourceName ?? r.from,
        subject: r.subject,
        category: r.category,
        summary: r.summary,
        importance: r.importance,
        actions: r.actionItems?.map((a) => a.text),
        unread: !r.seen,
        date: r.date.toISOString(),
      }))
    ),
  })

  const digest: Digest = {
    ...result,
    highlights: result.highlights.filter((h) => ids.has(h.messageId)),
    todos: result.todos.map((t) => ({ ...t, messageId: t.messageId && ids.has(t.messageId) ? t.messageId : null })),
    generatedAt: Date.now(),
    windowHours,
    messageCount: rows.length,
  }
  await setSetting("digest", digest)
  return digest
}
