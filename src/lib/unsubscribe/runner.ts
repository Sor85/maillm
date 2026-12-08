import "server-only"

import { and, desc, eq, inArray } from "drizzle-orm"
import { accounts, db, messages, ready, unsubscribeJobs, type UnsubscribeJob, type UnsubscribeMethod, type UnsubscribeStep } from "@/lib/db"
import { configOf, errorText, smtpTransport } from "@/lib/mail/client"
import { runBrowserAgent } from "./agent"
import { isPublicUrl } from "./net"

const ACTIVE: UnsubscribeJob["status"][] = ["queued", "running"]

// 后台浏览器较重，批量退订时限制同时运行的实例数
const BROWSER_SLOTS = Number(process.env.MAILLM_BROWSER_CONCURRENCY ?? 2)
let browsersInUse = 0
const browserWaiters: (() => void)[] = []

async function withBrowserSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (browsersInUse >= BROWSER_SLOTS) await new Promise<void>((resolve) => browserWaiters.push(resolve))
  browsersInUse++
  try {
    return await fn()
  } finally {
    browsersInUse--
    browserWaiters.shift()?.()
  }
}

// 步骤是 JSON 数组的读-改-写，按任务串行化，避免工具回调与 onStepEnd 交错时丢步骤
const stepChains = new Map<number, Promise<void>>()

function appendStep(jobId: number, step: Omit<UnsubscribeStep, "at">) {
  const at = Date.now()
  const next = (stepChains.get(jobId) ?? Promise.resolve()).then(async () => {
    const job = await db.query.unsubscribeJobs.findFirst({ where: eq(unsubscribeJobs.id, jobId) })
    if (!job) return
    await db
      .update(unsubscribeJobs)
      .set({ steps: [...job.steps, { ...step, at }] })
      .where(eq(unsubscribeJobs.id, jobId))
  })
  stepChains.set(jobId, next.catch(() => {}))
  return next
}

async function finish(jobId: number, status: UnsubscribeJob["status"], method: UnsubscribeMethod | null, error?: string) {
  await stepChains.get(jobId)
  stepChains.delete(jobId)
  await db
    .update(unsubscribeJobs)
    .set({ status, method, error: error ?? null, finishedAt: new Date() })
    .where(eq(unsubscribeJobs.id, jobId))
}

async function tryOneClick(url: string) {
  if (!(await isPublicUrl(url))) throw new Error("退订地址不是公网地址，已拒绝请求")
  // RFC 8058：对 List-Unsubscribe 中的 https 地址 POST 固定表单体，不跟随登录、不带 Cookie
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`服务器返回 ${res.status}`)
  return res.status
}

function parseMailto(raw: string) {
  const url = new URL(raw)
  return {
    to: decodeURIComponent(url.pathname),
    subject: url.searchParams.get("subject") ?? "unsubscribe",
    body: url.searchParams.get("body") ?? "unsubscribe",
  }
}

async function run(jobId: number) {
  const job = await db.query.unsubscribeJobs.findFirst({ where: eq(unsubscribeJobs.id, jobId) })
  if (!job?.messageId) return
  const message = await db.query.messages.findFirst({ where: eq(messages.id, job.messageId) })
  const account = message && (await db.query.accounts.findFirst({ where: eq(accounts.id, message.accountId) }))
  if (!message || !account) return finish(jobId, "failed", null, "邮件或账户已被删除")
  const info = message.unsubscribe
  if (!info) return finish(jobId, "failed", null, "这封邮件没有可用的退订方式")

  await db.update(unsubscribeJobs).set({ status: "running" }).where(eq(unsubscribeJobs.id, jobId))
  const log = (kind: UnsubscribeStep["kind"], text: string, method?: UnsubscribeMethod, screenshot?: string) =>
    appendStep(jobId, { kind, text, method, screenshot })

  // 第一层：RFC 8058 一键退订
  if (info.oneClick) {
    const url = info.http.find((u) => u.startsWith("https:"))!
    await log("info", `发送标准一键退订请求到 ${new URL(url).host}`, "one-click")
    try {
      const status = await tryOneClick(url)
      await log("success", `服务器已确认（HTTP ${status}）`, "one-click")
      return finish(jobId, "success", "one-click")
    } catch (e) {
      await log("error", `一键退订失败：${errorText(e)}`, "one-click")
    }
  }

  // 第二层：mailto 退订邮件
  if (info.mailto.length) {
    try {
      const mail = parseMailto(info.mailto[0])
      await log("info", `向 ${mail.to} 发送退订邮件`, "mailto")
      await smtpTransport(configOf(account)).sendMail({
        from: account.email,
        to: mail.to,
        subject: mail.subject,
        text: mail.body,
      })
      await log("success", "退订邮件已发出，发件方通常会在几天内处理", "mailto")
      return finish(jobId, "success", "mailto")
    } catch (e) {
      await log("error", `发送退订邮件失败：${errorText(e)}`, "mailto")
    }
  }

  // 第三层：AI 驱动后台浏览器
  const urls = [...new Set([...info.http, ...info.bodyLinks])]
  if (!urls.length) return finish(jobId, "failed", null, "没有其他可用的退订方式")
  await log("info", "启动后台浏览器，由 AI 打开退订页面", "browser")
  try {
    if (browsersInUse >= BROWSER_SLOTS) await log("info", "等待空闲的后台浏览器…", "browser")
    const result = await withBrowserSlot(() =>
      runBrowserAgent({
        jobId,
        urls,
        email: account.email,
        sender: message.sourceName ?? message.fromName ?? message.fromAddress,
        log: (kind, text, screenshot) => log(kind, text, "browser", screenshot),
      })
    )
    await log(result.success ? "success" : "error", result.summary, "browser")
    return finish(jobId, result.success ? "success" : "manual", "browser", result.success ? undefined : result.summary)
  } catch (e) {
    await log("error", errorText(e), "browser")
    return finish(jobId, "manual", "browser", errorText(e))
  }
}

/** 创建退订任务并在后台执行；同一账户下同一发件人已有进行中的任务时直接返回该任务。 */
export async function startUnsubscribe(messageId: number) {
  await ready()
  const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) })
  if (!message) throw new Error("邮件不存在")
  const existing = await db.query.unsubscribeJobs.findFirst({
    where: and(
      eq(unsubscribeJobs.accountId, message.accountId),
      eq(unsubscribeJobs.senderAddress, message.fromAddress),
      inArray(unsubscribeJobs.status, ACTIVE)
    ),
  })
  if (existing) return existing
  const [job] = await db
    .insert(unsubscribeJobs)
    .values({
      senderAddress: message.fromAddress,
      senderName: message.sourceName ?? message.fromName,
      messageId,
      accountId: message.accountId,
    })
    .returning()
  void run(job.id).catch(async (e) => {
    await appendStep(job.id, { kind: "error", text: errorText(e) })
    await finish(job.id, "failed", null, errorText(e))
  })
  return job
}

export async function getJob(id: number) {
  await ready()
  return db.query.unsubscribeJobs.findFirst({ where: eq(unsubscribeJobs.id, id) })
}

export async function listJobs(limit = 50) {
  await ready()
  return db.select().from(unsubscribeJobs).orderBy(desc(unsubscribeJobs.createdAt)).limit(limit)
}

export async function recoverStaleJobs() {
  await ready()
  await db
    .update(unsubscribeJobs)
    .set({ status: "failed", error: "服务重启，任务中断", finishedAt: new Date() })
    .where(inArray(unsubscribeJobs.status, ACTIVE))
}
