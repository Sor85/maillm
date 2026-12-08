import "server-only"

import { and, desc, eq, gt, gte } from "drizzle-orm"
import { z } from "zod"
import { db, messages, ready } from "@/lib/db"
import { getAISettings, getSetting, setSetting } from "@/lib/settings"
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
      })
    )
    .max(5),
  skippable: z.number().int().describe("可以直接忽略的邮件数量（广告、无需处理的通知）"),
})

export type Digest = Omit<z.infer<typeof digestSchema>, "highlights"> & {
  highlights: (z.infer<typeof digestSchema>["highlights"][number] & { category: string | null })[]
  generatedAt: number
  windowHours: number
  messageCount: number
}

export async function getCachedDigest() {
  return getSetting<Digest>("digest")
}

const STALE_MS = 6 * 3600_000
const RETRY_MS = 10 * 60_000

const g = globalThis as unknown as { __maillmDigest?: { running: boolean; failedAt: number } }
const auto = (g.__maillmDigest ??= { running: false, failedAt: 0 })

/** 没有简报，或简报超过 6 小时且之后有新分析完成的邮件时需要重新生成；AI 未配置时不生成。 */
async function needsRefresh(digest: Digest | null) {
  const s = await getAISettings()
  if (!s.model || !(s.apiKey || process.env.AI_API_KEY)) return false
  if (!digest) return true
  if (Date.now() - digest.generatedAt < STALE_MS) return false
  await ready()
  const [row] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.aiStatus, "done"), gt(messages.analyzedAt, new Date(digest.generatedAt))))
    .limit(1)
  return !!row
}

/**
 * 概览页读取简报时按需在后台生成，只在有人查看时调用模型。
 * 同一时间只跑一次；失败后 10 分钟内不再自动重试，避免每次轮询都请求模型。
 */
export async function digestState() {
  const digest = (await getCachedDigest()) ?? null
  if (!auto.running && Date.now() - auto.failedAt > RETRY_MS && (await needsRefresh(digest))) {
    auto.running = true
    void generateDigest(digest?.windowHours ?? 48)
      .catch((e) => {
        auto.failedAt = Date.now()
        console.error("[maillm] auto digest failed", e)
      })
      .finally(() => {
        auto.running = false
      })
  }
  return { digest, generating: auto.running }
}

export type DigestState = Awaited<ReturnType<typeof digestState>>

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
      skippable: 0,
      generatedAt: Date.now(),
      windowHours,
      messageCount: 0,
    }
    await setSetting("digest", empty)
    return empty
  }

  const { model, settings } = await getModel()
  const byId = new Map(rows.map((r) => [r.id, r]))
  const result = await generateStructured({
    model,
    schema: digestSchema,
    instructions: [
      `你是收件箱简报助手，基于邮件的 AI 分析结果生成简报，文字使用${settings.language}。`,
      "highlights 只挑选真正需要关注的邮件（重要、紧急、有截止时间或需要回复），按优先级排序；营销广告不进入 highlights。messageId 必须来自给定列表。",
    ].join("\n"),
    prompt: JSON.stringify(
      rows.map((r) => ({
        id: r.id,
        from: r.sourceName ?? r.from,
        subject: r.subject,
        category: r.category,
        summary: r.summary,
        importance: r.importance,
        unread: !r.seen,
        date: r.date.toISOString(),
      }))
    ),
  })

  const digest: Digest = {
    ...result,
    // 分类取邮件自身的分析结果，不让模型重复判定
    highlights: result.highlights.filter((h) => byId.has(h.messageId)).map((h) => ({ ...h, category: byId.get(h.messageId)!.category })),
    generatedAt: Date.now(),
    windowHours,
    messageCount: rows.length,
  }
  await setSetting("digest", digest)
  return digest
}
