import "server-only"

import { enqueueAnalysis } from "@/lib/ai/queue"
import { enqueueAutomation, pruneRuns } from "@/lib/automation/engine"
import { syncBots } from "@/lib/automation/runtime"
import { syncAll } from "@/lib/mail/client"
import { recoverStaleJobs } from "@/lib/unsubscribe/runner"

const INTERVAL = Number(process.env.MAILLM_SYNC_INTERVAL_MINUTES ?? 5) * 60_000

const g = globalThis as unknown as { __maillmScheduler?: NodeJS.Timeout }

/** 服务启动时恢复中断的任务，并按间隔自动同步所有邮箱。bot 收消息不依赖自动同步，单独启动。 */
export function startScheduler() {
  // syncBots 按通道 id 去重，重复调用不会重复轮询
  void syncBots().catch((e) => console.error("[maillm] bot startup failed", e))
  if (g.__maillmScheduler || INTERVAL <= 0) return
  void recoverStaleJobs()
    .then(() => {
      enqueueAnalysis()
      enqueueAutomation()
    })
    .catch((e) => console.error("[maillm] startup recovery failed", e))
  const tick = () => {
    void syncAll().catch((e) => console.error("[maillm] sync failed", e))
    void pruneRuns().catch(() => {})
  }
  setTimeout(tick, 5_000)
  g.__maillmScheduler = setInterval(tick, INTERVAL)
}
