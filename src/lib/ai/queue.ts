import "server-only"

import { count, desc, eq, inArray } from "drizzle-orm"
import { db, messages, ready } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { enqueueAutomation } from "@/lib/automation/engine"
import { getAISettings } from "@/lib/settings"
import { AINotConfiguredError } from "./model"
import { analyzeMessage } from "./analyze"

const CONCURRENCY = Number(process.env.MAILLM_AI_CONCURRENCY ?? 3)

const g = globalThis as unknown as {
  __maillmQueue?: { running: boolean; again: boolean; manual: boolean; processed: number; total: number }
}
const state = (g.__maillmQueue ??= { running: false, again: false, manual: false, processed: 0, total: 0 })

export function queueState() {
  return { running: state.running, processed: state.processed, total: state.total }
}

export async function analyzeOne(id: number) {
  await ready()
  const m = await db.query.messages.findFirst({ where: eq(messages.id, id) })
  if (!m) throw new Error("邮件不存在")
  await db.update(messages).set({ aiStatus: "running", aiError: null }).where(eq(messages.id, id))
  try {
    const a = await analyzeMessage(m)
    // 分析前就已回复过的邮件（在其他客户端回复）直接算作已处理；重新分析不覆盖已有的处理状态
    const done = a.attention && m.answered && !m.doneAt ? { doneAt: new Date() } : {}
    const [row] = await db
      .update(messages)
      .set({ ...a, attentionReason: a.attention ? a.attentionReason : null, ...done, aiStatus: "done", analyzedAt: new Date() })
      .where(eq(messages.id, id))
      .returning()
    return row
  } catch (e) {
    await db
      .update(messages)
      .set({ aiStatus: e instanceof AINotConfiguredError ? "pending" : "error", aiError: errorText(e) })
      .where(eq(messages.id, id))
    throw e
  }
}

async function drain() {
  const s = await getAISettings()
  // 手动触发的一轮不受「自动分析新邮件」开关限制
  if ((!s.autoAnalyze && !state.manual) || !s.model) return false
  const pending = await db
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.aiStatus, "pending"))
    .orderBy(desc(messages.date))
    .limit(200)
  state.total = pending.length
  state.processed = 0
  const ids = pending.map((p) => p.id)
  let stop = false
  async function worker() {
    while (!stop) {
      const id = ids.shift()
      if (id === undefined) return
      try {
        await analyzeOne(id)
      } catch (e) {
        if (e instanceof AINotConfiguredError) stop = true
      }
      // 分析完成（含失败）后的新邮件可以进入自动化规则
      enqueueAutomation()
      state.processed++
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  // 一批取满说明可能还有剩余，继续下一批
  return !stop && pending.length === 200
}

/** 触发后台分析；正在运行时只标记再跑一轮，避免并发重复处理。manual 为 true 时本轮忽略自动分析开关。 */
export function enqueueAnalysis(opts?: { manual?: boolean }) {
  if (opts?.manual) state.manual = true
  if (state.running) {
    state.again = true
    return
  }
  state.running = true
  void (async () => {
    try {
      await ready()
      // 进程重启时把卡在 running 的记录恢复为 pending
      await db.update(messages).set({ aiStatus: "pending" }).where(eq(messages.aiStatus, "running"))
      let more = false
      do {
        state.again = false
        more = await drain()
      } while (state.again || more)
    } catch (e) {
      console.error("[maillm] analysis queue failed", e)
    } finally {
      state.running = false
      state.manual = false
      state.total = 0
    }
  })()
}

/** 把失败邮件（history 为 true 时改为未分析的历史邮件）或指定邮件恢复为待分析并触发队列。 */
export async function resetForReanalysis(ids?: number[], opts?: { manual?: boolean; history?: boolean }) {
  await ready()
  const where = ids?.length ? inArray(messages.id, ids) : eq(messages.aiStatus, opts?.history ? "idle" : "error")
  await db.update(messages).set({ aiStatus: "pending", aiError: null }).where(where)
  enqueueAnalysis(opts)
}

/** 分析概况：各状态数量、队列进度与失败原因，供概览页的分析详情弹窗使用。 */
export async function analysisOverview() {
  await ready()
  const s = await getAISettings()
  const rows = await db.select({ status: messages.aiStatus, n: count() }).from(messages).groupBy(messages.aiStatus)
  const counts = { idle: 0, pending: 0, running: 0, done: 0, error: 0 }
  for (const r of rows) counts[r.status] = r.n
  const errors = await db
    .select({ error: messages.aiError, n: count() })
    .from(messages)
    .where(eq(messages.aiStatus, "error"))
    .groupBy(messages.aiError)
    .orderBy(desc(count()))
    .limit(5)
  return {
    counts,
    // 历史邮件（idle）不自动分析，不计入进度
    total: counts.pending + counts.running + counts.done + counts.error,
    queue: { ...queueState(), manual: state.manual },
    errors: errors.map((e) => ({ error: e.error || "未知错误", n: e.n })),
    autoAnalyze: s.autoAnalyze,
    model: s.model,
    configured: !!s.model && (!!s.apiKey || !!process.env.AI_API_KEY),
  }
}

export type AnalysisOverview = Awaited<ReturnType<typeof analysisOverview>>
