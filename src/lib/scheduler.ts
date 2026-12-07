import "server-only"

import { enqueueAnalysis } from "@/lib/ai/queue"
import { syncAll } from "@/lib/mail/client"
import { recoverStaleJobs } from "@/lib/unsubscribe/runner"

const INTERVAL = Number(process.env.MAILLM_SYNC_INTERVAL_MINUTES ?? 5) * 60_000

const g = globalThis as unknown as { __maillmScheduler?: NodeJS.Timeout }

/** 服务启动时恢复中断的任务，并按间隔自动同步所有邮箱。 */
export function startScheduler() {
  if (g.__maillmScheduler || INTERVAL <= 0) return
  void recoverStaleJobs()
    .then(() => enqueueAnalysis())
    .catch((e) => console.error("[maillm] startup recovery failed", e))
  const tick = () => void syncAll().catch((e) => console.error("[maillm] sync failed", e))
  setTimeout(tick, 5_000)
  g.__maillmScheduler = setInterval(tick, INTERVAL)
}
