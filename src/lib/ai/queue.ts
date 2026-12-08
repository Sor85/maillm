import "server-only"

import { desc, eq, inArray } from "drizzle-orm"
import { db, messages, ready } from "@/lib/db"
import { errorText } from "@/lib/mail/client"
import { enqueueAutomation } from "@/lib/automation/engine"
import { getAISettings } from "@/lib/settings"
import { AINotConfiguredError } from "./model"
import { analyzeMessage } from "./analyze"

const CONCURRENCY = Number(process.env.MAILLM_AI_CONCURRENCY ?? 3)

const g = globalThis as unknown as {
  __maillmQueue?: { running: boolean; again: boolean; processed: number; total: number }
}
const state = (g.__maillmQueue ??= { running: false, again: false, processed: 0, total: 0 })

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
    const [row] = await db
      .update(messages)
      .set({ ...a, aiStatus: "done", analyzedAt: new Date() })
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
  if (!s.autoAnalyze || !s.model) return false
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

/** 触发后台分析；正在运行时只标记再跑一轮，避免并发重复处理。 */
export function enqueueAnalysis() {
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
      state.total = 0
    }
  })()
}

export async function resetForReanalysis(ids?: number[]) {
  await ready()
  const where = ids?.length ? inArray(messages.id, ids) : eq(messages.aiStatus, "error")
  await db.update(messages).set({ aiStatus: "pending", aiError: null }).where(where)
  enqueueAnalysis()
}
