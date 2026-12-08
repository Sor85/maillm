import "server-only"

import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm"
import { accounts, automationRuns, automations, channels, db, messages, ready, type Automation, type Channel, type Message } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { getAISettings, resolveApiKey } from "@/lib/settings"
import { deliver, outboundOf } from "./channels"
import { buildEvent } from "./event"
import { judge, matchConditions, type Judgement } from "./rules"
import { rememberNotification } from "./sessions"

/** 收件时间早于此值的邮件不再触发规则：服务停机较久后补拉的邮件不集中推送。 */
const MAX_AGE = 3 * 86_400_000

const g = globalThis as unknown as { __maillmAutomation?: { running: boolean; again: boolean } }
const state = (g.__maillmAutomation ??= { running: false, again: false })

/** AI 已启用时等分析完成再匹配，规则才能用上分类、重要度；未启用时直接按原始字段匹配。 */
async function aiActive() {
  const s = await getAISettings()
  return s.autoAnalyze && !!s.model && !!resolveApiKey(s)
}

export async function recordRun(run: typeof automationRuns.$inferInsert) {
  await db.insert(automationRuns).values(run).onConflictDoNothing()
}

/** 把一封邮件按规则投递到各通道；同一规则、邮件、通道组合只投递一次。 */
export async function dispatch(rule: Pick<Automation, "id" | "name" | "template" | "channelIds">, m: Message, chans: Channel[], reason = "") {
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, m.accountId), columns: { name: true, email: true } })
  const event = await buildEvent(m, account, { rule: rule.name, reason })
  const out = outboundOf(event, rule.template)
  await Promise.all(
    chans
      .filter((c) => rule.channelIds.includes(c.id))
      .map(async (c) => {
        try {
          const r = await deliver(c, out)
          if (r.platformMessageId) rememberNotification(c.id, r.platformMessageId, m.id)
          await recordRun({ automationId: rule.id, channelId: c.id, messageId: m.id, status: "success", detail: r.detail })
        } catch (e) {
          await recordRun({ automationId: rule.id, channelId: c.id, messageId: m.id, status: "failed", detail: errorText(e) })
        }
      })
  )
  await db
    .update(automations)
    .set({ hits: sql`${automations.hits} + 1`, lastHitAt: new Date() })
    .where(eq(automations.id, rule.id))
}

async function processMessage(m: Message, rules: Automation[], chans: Channel[]) {
  if (Date.now() - m.date.getTime() > MAX_AGE) return
  const hard = rules.filter((r) => matchConditions(m, r.conditions))
  if (!hard.length) return
  const needAI = hard.filter((r) => r.aiCondition.trim())
  let verdicts = new Map<number, Judgement>()
  if (needAI.length) {
    try {
      verdicts = await judge(m, needAI)
    } catch (e) {
      for (const r of needAI) await recordRun({ automationId: r.id, messageId: m.id, status: "failed", detail: `AI 判断失败：${errorText(e)}` })
    }
  }
  for (const r of hard) {
    const v = r.aiCondition.trim() ? verdicts.get(r.id) : undefined
    if (r.aiCondition.trim() && !v?.matched) continue
    await dispatch(r, m, chans, v?.reason)
  }
}

async function drain() {
  const useAI = await aiActive()
  const where = [eq(messages.automationStatus, "pending")]
  // 分析失败（error）的邮件同样放行，避免一直等待
  if (useAI) where.push(inArray(messages.aiStatus, ["done", "error"]))
  const batch = await db
    .select()
    .from(messages)
    .where(and(...where))
    .orderBy(asc(messages.date))
    .limit(50)
  if (!batch.length) return false
  const rules = await db.select().from(automations).where(eq(automations.enabled, true))
  const chans = await db.select().from(channels).where(eq(channels.enabled, true))
  for (const m of batch) {
    try {
      if (rules.length) await processMessage(m, rules, chans)
    } catch (e) {
      console.error("[maillm] automation failed", m.id, e)
    }
    await db.update(messages).set({ automationStatus: "done" }).where(eq(messages.id, m.id))
  }
  return batch.length === 50
}

/** 触发规则处理；运行中只标记再跑一轮。 */
export function enqueueAutomation() {
  if (state.running) {
    state.again = true
    return
  }
  state.running = true
  void (async () => {
    try {
      await ready()
      let more = false
      do {
        state.again = false
        more = await drain()
      } while (state.again || more)
    } catch (e) {
      console.error("[maillm] automation queue failed", e)
    } finally {
      state.running = false
    }
  })()
}

/** 执行记录只保留最近 30 天。 */
export async function pruneRuns() {
  await ready()
  await db.delete(automationRuns).where(lt(automationRuns.createdAt, new Date(Date.now() - 30 * 86_400_000)))
}

/** 规则预览：用最近的邮件试跑硬条件，命中不多时再试跑 AI 条件，不实际投递。 */
export async function previewRule(rule: Pick<Automation, "conditions" | "aiCondition">, limit = 200) {
  await ready()
  const recent = await db.select().from(messages).orderBy(desc(messages.date)).limit(limit)
  const hits = recent.filter((m) => matchConditions(m, rule.conditions))
  const ai = rule.aiCondition.trim()
  const sample = hits.slice(0, 8)
  const results = await Promise.all(
    sample.map(async (m) => {
      let matched: boolean | null = null
      let reason = ""
      if (ai) {
        try {
          const v = (await judge(m, [{ id: 1, aiCondition: ai }])).get(1)
          matched = v?.matched ?? false
          reason = v?.reason ?? ""
        } catch (e) {
          reason = `AI 判断失败：${errorText(e)}`
        }
      }
      return { id: m.id, subject: m.subject || "（无主题）", from: m.sourceName || m.fromName || m.fromAddress, date: m.date.getTime(), matched, reason }
    })
  )
  return { scanned: recent.length, hardHits: hits.length, results }
}
