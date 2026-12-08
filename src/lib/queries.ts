import "server-only"

import { and, count, desc, eq, gte, inArray, isNotNull, like, lt, or, sql } from "drizzle-orm"
import { accounts, db, messages, ready, unsubscribeJobs, type MailCategory, type UnsubscribeInfo } from "@/lib/db"
import { isSyncing } from "@/lib/mail/client"
import { AUTO_AVATAR_VERSION, customAvatarVersion } from "@/lib/avatars"
import { queueState } from "@/lib/ai/queue"
import { syncOf } from "@/lib/settings"
import { unsubscribeMethods } from "@/lib/unsubscribe/parse"

export interface ListFilter {
  accountId?: number
  category?: MailCategory
  unread?: boolean
  flagged?: boolean
  important?: boolean
  q?: string
  sender?: string
  cursor?: string
  limit?: number
}

const listColumns = {
  id: messages.id,
  accountId: messages.accountId,
  fromName: messages.fromName,
  fromAddress: messages.fromAddress,
  subject: messages.subject,
  snippet: messages.snippet,
  date: messages.date,
  seen: messages.seen,
  flagged: messages.flagged,
  hasAttachments: messages.hasAttachments,
  aiStatus: messages.aiStatus,
  category: messages.category,
  sourceName: messages.sourceName,
  sourceType: messages.sourceType,
  sourceDomain: messages.sourceDomain,
  summary: messages.summary,
  importance: messages.importance,
  isAd: messages.isAd,
  hasUnsubscribe: sql<boolean>`${messages.unsubscribe} is not null`.mapWith(Boolean),
}

export type MessageListItem = Awaited<ReturnType<typeof listMessages>>["items"][number]

export async function listMessages(f: ListFilter) {
  await ready()
  const limit = Math.min(f.limit ?? 50, 100)
  const where = []
  if (f.accountId) where.push(eq(messages.accountId, f.accountId))
  if (f.category) where.push(eq(messages.category, f.category))
  if (f.unread) where.push(eq(messages.seen, false))
  if (f.flagged) where.push(eq(messages.flagged, true))
  if (f.important) where.push(gte(messages.importance, 4))
  if (f.sender) where.push(eq(messages.fromAddress, f.sender))
  if (f.q) {
    const q = `%${f.q}%`
    where.push(
      or(
        like(messages.subject, q),
        like(messages.fromName, q),
        like(messages.fromAddress, q),
        like(messages.sourceName, q),
        like(messages.summary, q),
        like(messages.snippet, q)
      )!
    )
  }
  if (f.cursor) {
    const [ts, id] = f.cursor.split("_").map(Number)
    where.push(or(lt(messages.date, new Date(ts)), and(eq(messages.date, new Date(ts)), lt(messages.id, id)))!)
  }
  const rows = await db
    .select(listColumns)
    .from(messages)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(messages.date), desc(messages.id))
    .limit(limit + 1)
  const items = rows.slice(0, limit)
  const last = items.at(-1)
  return {
    items,
    nextCursor: rows.length > limit && last ? `${last.date.getTime()}_${last.id}` : null,
  }
}

export async function categoryCounts(accountId?: number) {
  await ready()
  const rows = await db
    .select({ category: messages.category, total: count(), unread: sql<number>`sum(case when ${messages.seen} = 0 then 1 else 0 end)` })
    .from(messages)
    .where(accountId ? eq(messages.accountId, accountId) : undefined)
    .groupBy(messages.category)
  return rows.map((r) => ({ category: r.category ?? "other", total: r.total, unread: Number(r.unread ?? 0) }))
}

export async function listAccounts() {
  await ready()
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      email: accounts.email,
      provider: accounts.provider,
      color: accounts.color,
      lastSyncAt: accounts.lastSyncAt,
      lastError: accounts.lastError,
      syncInterval: accounts.syncInterval,
      syncLimit: accounts.syncLimit,
      imapHost: accounts.imapHost,
      imapPort: accounts.imapPort,
      imapSecure: accounts.imapSecure,
      smtpHost: accounts.smtpHost,
      smtpPort: accounts.smtpPort,
      smtpSecure: accounts.smtpSecure,
      username: accounts.username,
      total: count(messages.id),
      unread: sql<number>`coalesce(sum(case when ${messages.seen} = 0 then 1 else 0 end), 0)`,
    })
    .from(accounts)
    // 用 left join + group by 统计：drizzle 在单表查询中输出不带表名的列，关联子查询会把 accounts.id 误绑到 messages.id
    .leftJoin(messages, eq(messages.accountId, accounts.id))
    .groupBy(accounts.id)
    .orderBy(accounts.id)
  return Promise.all(
    rows.map(async (r) => {
      const version = await customAvatarVersion(r.id)
      // 版本号随自定义头像变化，浏览器可长期缓存头像
      const { syncInterval, syncLimit, ...rest } = r
      return { ...rest, sync: syncOf({ syncInterval, syncLimit }), syncing: isSyncing(r.id), customAvatar: version !== null, avatar: `/api/accounts/${r.id}/avatar?v=${version ?? `auto${AUTO_AVATAR_VERSION}`}` }
    })
  )
}

export type AccountSummary = Awaited<ReturnType<typeof listAccounts>>[number]

const DAY = 86_400_000

export async function dashboardStats() {
  await ready()
  const now = Date.now()
  const startToday = new Date()
  startToday.setHours(0, 0, 0, 0)
  const since14 = new Date(startToday.getTime() - 13 * DAY)

  const [totals] = await db
    .select({
      total: count(),
      unread: sql<number>`sum(case when ${messages.seen} = 0 then 1 else 0 end)`,
      today: sql<number>`sum(case when ${messages.date} >= ${startToday.getTime()} then 1 else 0 end)`,
      analyzed: sql<number>`sum(case when ${messages.aiStatus} = 'done' then 1 else 0 end)`,
      ads: sql<number>`sum(case when ${messages.isAd} = 1 then 1 else 0 end)`,
      important: sql<number>`sum(case when ${messages.importance} >= 4 and ${messages.seen} = 0 then 1 else 0 end)`,
    })
    .from(messages)

  const dayExpr = sql<string>`date(${messages.date} / 1000, 'unixepoch', 'localtime')`
  const daily = await db
    .select({ day: dayExpr, accountId: messages.accountId, n: count() })
    .from(messages)
    .where(gte(messages.date, since14))
    .groupBy(dayExpr, messages.accountId)

  const days: string[] = []
  for (let i = 0; i < 14; i++) {
    const d = new Date(since14.getTime() + i * DAY)
    days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)
  }

  const topSenders = await db
    .select({
      address: messages.fromAddress,
      name: sql<string>`coalesce(max(${messages.sourceName}), max(${messages.fromName}), ${messages.fromAddress})`,
      domain: sql<string | null>`max(${messages.sourceDomain})`,
      category: sql<MailCategory | null>`max(${messages.category})`,
      n: count(),
    })
    .from(messages)
    .where(gte(messages.date, new Date(now - 30 * DAY)))
    .groupBy(messages.fromAddress)
    .orderBy(desc(count()))
    .limit(6)

  const [{ senders: unsubscribable }] = await db
    .select({ senders: sql<number>`count(distinct ${messages.fromAddress})` })
    .from(messages)
    .where(isNotNull(messages.unsubscribe))

  return {
    totals: {
      total: totals.total,
      unread: Number(totals.unread ?? 0),
      today: Number(totals.today ?? 0),
      analyzed: Number(totals.analyzed ?? 0),
      ads: Number(totals.ads ?? 0),
      important: Number(totals.important ?? 0),
      unsubscribable: Number(unsubscribable ?? 0),
    },
    categories: await categoryCounts(),
    days,
    daily,
    topSenders,
    queue: queueState(),
  }
}

export type DashboardStats = Awaited<ReturnType<typeof dashboardStats>>

/**
 * 订阅按「收件账户 × 发件方」聚合：退订针对收件地址生效，同一发件方在不同账户下各自统计、各自记录退订状态。
 */
export async function subscriptions() {
  await ready()
  const rows = await db
    .select({
      accountId: messages.accountId,
      address: messages.fromAddress,
      name: sql<string>`coalesce(max(${messages.sourceName}), max(${messages.fromName}), ${messages.fromAddress})`,
      domain: sql<string | null>`max(${messages.sourceDomain})`,
      category: sql<MailCategory | null>`max(${messages.category})`,
      total: count(),
      unread: sql<number>`sum(case when ${messages.seen} = 0 then 1 else 0 end)`,
      ads: sql<number>`sum(case when ${messages.isAd} = 1 then 1 else 0 end)`,
      lastDate: sql<number>`max(${messages.date})`,
      firstDate: sql<number>`min(${messages.date})`,
      // 关联子查询必须显式写外层表名：drizzle 单表查询输出不带表名的列，会被内层 m2 遮蔽
      latestId: sql<number>`(select m2.id from ${messages} m2 where m2.account_id = "messages"."account_id" and m2.from_address = "messages"."from_address" and m2.unsubscribe is not null order by m2.date desc limit 1)`,
      unsubscribe: sql<string | null>`(select m2.unsubscribe from ${messages} m2 where m2.account_id = "messages"."account_id" and m2.from_address = "messages"."from_address" and m2.unsubscribe is not null order by m2.date desc limit 1)`,
    })
    .from(messages)
    .where(or(isNotNull(messages.unsubscribe), eq(messages.isAd, true)))
    .groupBy(messages.accountId, messages.fromAddress)
    .orderBy(desc(count()))

  const addresses = [...new Set(rows.map((r) => r.address))]
  const since = new Date(Date.now() - 8 * 7 * DAY)
  const weekExpr = sql<number>`cast((${Date.now()} - ${messages.date}) / ${7 * DAY} as integer)`
  const weekly = addresses.length
    ? await db
        .select({ accountId: messages.accountId, address: messages.fromAddress, week: weekExpr, n: count() })
        .from(messages)
        .where(and(inArray(messages.fromAddress, addresses), gte(messages.date, since)))
        .groupBy(messages.accountId, messages.fromAddress, weekExpr)
    : []
  const jobs = addresses.length
    ? await db
        .select()
        .from(unsubscribeJobs)
        .where(inArray(unsubscribeJobs.senderAddress, addresses))
        .orderBy(desc(unsubscribeJobs.createdAt))
    : []

  return rows.map((r) => {
    const weeks = Array.from({ length: 8 }, () => 0)
    for (const w of weekly) if (w.accountId === r.accountId && w.address === r.address && w.week >= 0 && w.week < 8) weeks[7 - w.week] = w.n
    const job = jobs.find((j) => j.accountId === r.accountId && j.senderAddress === r.address) ?? null
    const info = r.unsubscribe ? (JSON.parse(r.unsubscribe) as UnsubscribeInfo) : null
    const lastDate = Number(r.lastDate)
    return {
      accountId: r.accountId,
      address: r.address,
      name: r.name,
      domain: r.domain,
      category: r.category,
      total: r.total,
      unread: Number(r.unread ?? 0),
      adRatio: r.total ? Number(r.ads ?? 0) / r.total : 0,
      lastDate,
      firstDate: Number(r.firstDate),
      latestId: r.latestId,
      methods: unsubscribeMethods(info),
      weeks,
      job: job && {
        id: job.id,
        status: job.status,
        method: job.method,
        error: job.error,
        createdAt: job.createdAt.getTime(),
        finishedAt: job.finishedAt?.getTime() ?? null,
        // 退订成功后仍收到新邮件，说明对方未生效
        stillSending: job.status === "success" && !!job.finishedAt && lastDate > job.finishedAt.getTime() + DAY,
      },
    }
  })
}

export type Subscription = Awaited<ReturnType<typeof subscriptions>>[number]
