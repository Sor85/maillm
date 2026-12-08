import "server-only"

import { enqueueAnalysis } from "@/lib/ai/queue"
import { enqueueAutomation, pruneRuns } from "@/lib/automation/engine"
import { syncBots } from "@/lib/automation/runtime"
import { syncAll } from "@/lib/mail/client"
import { recoverStaleJobs } from "@/lib/unsubscribe/runner"

// 每个邮箱的同步间隔各不相同：固定频率检查，到期的邮箱才同步
const TICK = 30_000
const PRUNE_EVERY = 10 * 60_000

const g = globalThis as unknown as { __maillmSyncScheduler?: { timer: NodeJS.Timeout; prunedAt: number } }

/** 服务启动时恢复中断的任务，并按各邮箱设置的间隔自动同步。bot 收消息不依赖自动同步，单独启动。 */
export function startScheduler() {
  // syncBots 按通道 id 去重，重复调用不会重复轮询
  void syncBots().catch((e) => console.error("[maillm] bot startup failed", e))
  if (g.__maillmSyncScheduler) return
  void recoverStaleJobs()
    .then(() => {
      enqueueAnalysis()
      enqueueAutomation()
    })
    .catch((e) => console.error("[maillm] startup recovery failed", e))
  const state = { timer: setInterval(() => void tick(), TICK), prunedAt: 0 }
  g.__maillmSyncScheduler = state
  async function tick() {
    await syncAll({ due: true }).catch((e) => console.error("[maillm] sync failed", e))
    if (Date.now() - state.prunedAt >= PRUNE_EVERY) {
      state.prunedAt = Date.now()
      await pruneRuns().catch(() => {})
    }
  }
  setTimeout(() => void tick(), 5_000)
}
