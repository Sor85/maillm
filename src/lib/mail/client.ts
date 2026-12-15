import "server-only"

import { ImapFlow } from "imapflow"
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser"
import nodemailer from "nodemailer"
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm"
import { decrypt } from "@/lib/crypto"
import { accounts, db, messages, ready, type Account } from "@/lib/db"
import { addressesIn, senderAuthOf, type SenderAuth } from "@/lib/mail/trust"
import { addContacts, syncOf } from "@/lib/settings"
import { buildUnsubscribeInfo } from "@/lib/unsubscribe/parse"

const BATCH_LIMIT = 500

export interface ConnectionConfig {
  email: string
  username: string
  password: string
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
}

export function configOf(account: Account): ConnectionConfig {
  return { ...account, password: decrypt(account.password) }
}

export function imapClient(cfg: ConnectionConfig) {
  return new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapSecure,
    auth: { user: cfg.username, pass: cfg.password },
    logger: false,
    clientInfo: { name: "MailLM", version: "0.1.5" },
  })
}

export function smtpTransport(cfg: ConnectionConfig) {
  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure,
    auth: { user: cfg.username, pass: cfg.password },
  })
}

export async function testConnection(cfg: ConnectionConfig) {
  const result: { imap: string | null; smtp: string | null } = { imap: null, smtp: null }
  const client = imapClient(cfg)
  try {
    await client.connect()
    await client.logout()
  } catch (e) {
    result.imap = errorText(e)
  }
  try {
    await smtpTransport(cfg).verify()
  } catch (e) {
    result.smtp = errorText(e)
  }
  return result
}

export function errorText(e: unknown) {
  if (e && typeof e === "object") {
    const o = e as { responseText?: string; response?: string; message?: string }
    return o.responseText ?? o.response ?? o.message ?? String(e)
  }
  return String(e)
}

function addressText(a?: AddressObject | AddressObject[]) {
  if (!a) return null
  return (Array.isArray(a) ? a : [a]).map((x) => x.text).join(", ") || null
}

function rawHeader(parsed: ParsedMail, key: string) {
  const line = parsed.headerLines.find((h) => h.key === key)?.line
  if (!line) return null
  return line.slice(line.indexOf(":") + 1).replace(/\r?\n[ \t]+/g, " ").trim()
}

/** 从只含部分头字段的原始头部文本中取第一条指定头，展开折行。 */
function firstHeader(raw: string, key: string) {
  const m = raw.match(new RegExp(`^${key}:([^\\r\\n]*(?:\\r?\\n[ \\t][^\\r\\n]*)*)`, "im"))
  return m ? m[1].replace(/\r?\n[ \t]+/g, " ").trim() : null
}

/**
 * 补齐本功能上线前已同步邮件的认证结论与已回复标记：只抓取 Authentication-Results 头和标记，不重新下载正文。
 * 每次同步最多处理 BATCH_LIMIT 封，服务器上已不存在的邮件记为 none，避免反复请求。
 */
async function backfillTrust(client: ImapFlow, accountId: number, maxUid: number) {
  const rows = await db
    .select({ uid: messages.uid, fromAddress: messages.fromAddress })
    .from(messages)
    .where(
      and(eq(messages.accountId, accountId), eq(messages.mailbox, "INBOX"), isNull(messages.senderAuth), lte(messages.uid, maxUid))
    )
    .orderBy(messages.uid)
    .limit(BATCH_LIMIT)
  if (!rows.length) return
  const fromOf = new Map(rows.map((r) => [r.uid, r.fromAddress]))
  const found = new Map<number, { senderAuth: SenderAuth; answered: boolean }>()
  for await (const msg of client.fetch(
    rows.map((r) => r.uid).join(","),
    { uid: true, flags: true, headers: ["authentication-results"] },
    { uid: true }
  )) {
    if (!fromOf.has(msg.uid)) continue
    const header = msg.headers ? firstHeader(msg.headers.toString("utf8"), "authentication-results") : null
    found.set(msg.uid, {
      senderAuth: senderAuthOf(header, fromOf.get(msg.uid) ?? ""),
      answered: msg.flags?.has("\\Answered") ?? false,
    })
  }
  // 按结论分组批量更新，组合最多 6 种
  const groups = new Map<string, number[]>()
  for (const { uid } of rows) {
    const v = found.get(uid) ?? { senderAuth: "none", answered: false }
    const key = `${v.senderAuth}:${v.answered}`
    groups.set(key, [...(groups.get(key) ?? []), uid])
  }
  for (const [key, uids] of groups) {
    const [senderAuth, answered] = key.split(":") as [SenderAuth, string]
    await db
      .update(messages)
      .set({ senderAuth, answered: answered === "true" })
      .where(and(eq(messages.accountId, accountId), eq(messages.mailbox, "INBOX"), inArray(messages.uid, uids)))
  }
}

function snippetOf(parsed: ParsedMail) {
  const text = parsed.text ?? ""
  return text.replace(/\s+/g, " ").trim().slice(0, 240)
}

function toRow(accountId: number, uid: number, flags: Set<string> | undefined, parsed: ParsedMail, fallbackDate?: Date) {
  const from = parsed.from?.value?.[0]
  const html = typeof parsed.html === "string" ? parsed.html : null
  return {
    accountId,
    uid,
    mailbox: "INBOX",
    messageId: parsed.messageId ?? null,
    inReplyTo: parsed.inReplyTo ?? null,
    references: Array.isArray(parsed.references)
      ? parsed.references.join(" ")
      : (parsed.references ?? null),
    fromName: from?.name || null,
    fromAddress: (from?.address ?? "").toLowerCase(),
    toText: addressText(parsed.to),
    ccText: addressText(parsed.cc),
    replyTo: addressText(parsed.replyTo),
    subject: parsed.subject ?? "",
    snippet: snippetOf(parsed),
    text: parsed.text ?? null,
    html,
    date: parsed.date ?? fallbackDate ?? new Date(),
    seen: flags?.has("\\Seen") ?? false,
    flagged: flags?.has("\\Flagged") ?? false,
    hasAttachments: parsed.attachments.some((a) => a.contentDisposition === "attachment"),
    answered: flags?.has("\\Answered") ?? false,
    senderAuth: senderAuthOf(rawHeader(parsed, "authentication-results"), from?.address ?? ""),
    unsubscribe: buildUnsubscribeInfo({
      header: rawHeader(parsed, "list-unsubscribe"),
      post: rawHeader(parsed, "list-unsubscribe-post"),
      html,
      text: parsed.text,
    }),
  }
}

type SyncRow = ReturnType<typeof toRow> & { automationStatus?: "pending" | null; aiStatus: "pending" | "idle" }

const globalSync = globalThis as unknown as { __maillmSyncing?: Set<number>; __maillmBackfilled?: Map<number, number> }
const syncing = (globalSync.__maillmSyncing ??= new Set())
// 账户 id → 已补齐的同步数量；进程重启后重新检查一次
const backfilled = (globalSync.__maillmBackfilled ??= new Map())

/**
 * 补拉更早的邮件，使本地覆盖服务器上最近 limit 封：首次同步只取最新一批，同步数量调大后也靠这里补齐。
 * 每次同步最多补 BATCH_LIMIT 封，先补较新的；补到的历史邮件不进入自动化规则，也不自动生成摘要。
 */
async function backfillOlder(client: ImapFlow, accountId: number, limit: number, exists: number) {
  if (exists === 0 || backfilled.get(accountId) === limit) return []
  const uids = await client.search({ seq: `${Math.max(1, exists - limit + 1)}:*` }, { uid: true })
  if (!uids || !uids.length) return []
  const have = new Set(
    (
      await db
        .select({ uid: messages.uid })
        .from(messages)
        .where(and(eq(messages.accountId, accountId), eq(messages.mailbox, "INBOX"), gte(messages.uid, Math.min(...uids))))
    ).map((r) => r.uid)
  )
  const missing = uids.filter((u) => !have.has(u)).sort((a, b) => b - a)
  const batch = missing.slice(0, BATCH_LIMIT)
  const rows: SyncRow[] = []
  if (batch.length) {
    for await (const msg of client.fetch(batch.join(","), { uid: true, flags: true, internalDate: true, source: true }, { uid: true })) {
      if (!msg.source) continue
      const parsed = await simpleParser(msg.source, { skipImageLinks: true })
      rows.push({ ...toRow(accountId, msg.uid, msg.flags, parsed, msg.internalDate ? new Date(msg.internalDate) : undefined), aiStatus: "idle" as const })
    }
  }
  if (missing.length <= BATCH_LIMIT) backfilled.set(accountId, limit)
  return rows
}

export function isSyncing(accountId: number) {
  return syncing.has(accountId)
}

/** 增量拉取 INBOX 新邮件：首次取最新一批，之后按 UID 续拉；更早的邮件按该邮箱的同步数量逐批补齐。 */
export async function syncAccount(accountId: number) {
  await ready()
  if (syncing.has(accountId)) return { added: 0, skipped: true }
  syncing.add(accountId)
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) })
  if (!account) {
    syncing.delete(accountId)
    throw new Error("账户不存在")
  }
  const { limit } = syncOf(account)
  const client = imapClient(configOf(account))
  let added = 0
  try {
    await client.connect()
    const lock = await client.getMailboxLock("INBOX")
    try {
      const box = client.mailbox
      if (!box) throw new Error("无法打开 INBOX")
      const validity = box.uidValidity.toString()
      const fresh = account.uidValidity !== validity
      if (fresh && account.uidValidity) {
        await db.delete(messages).where(and(eq(messages.accountId, accountId), eq(messages.mailbox, "INBOX")))
      }
      if (fresh) backfilled.delete(accountId)
      const lastUid = fresh ? 0 : account.lastUid
      let range: string
      let byUid: boolean
      if (lastUid === 0) {
        if (box.exists === 0) range = ""
        // 先取最新的一批，更早的部分由 backfillOlder 逐批补齐
        else range = `${Math.max(1, box.exists - Math.min(limit, BATCH_LIMIT) + 1)}:*`
        byUid = false
      } else {
        range = `${lastUid + 1}:*`
        byUid = true
      }

      let maxUid = lastUid
      if (range) {
        const rows: SyncRow[] = []
        for await (const msg of client.fetch(
          range,
          { uid: true, flags: true, internalDate: true, source: true },
          { uid: byUid }
        )) {
          // UID 区间 `n:*` 在没有新邮件时会返回最后一封，需要过滤
          if (msg.uid <= lastUid || !msg.source) continue
          maxUid = Math.max(maxUid, msg.uid)
          const parsed = await simpleParser(msg.source, { skipImageLinks: true })
          const internal = msg.internalDate ? new Date(msg.internalDate) : undefined
          // 只有增量同步到的新邮件进入自动化规则并自动生成摘要，首次同步的历史邮件不触发
          const incremental = lastUid > 0
          rows.push({
            ...toRow(accountId, msg.uid, msg.flags, parsed, internal),
            automationStatus: incremental ? ("pending" as const) : null,
            aiStatus: incremental ? ("pending" as const) : ("idle" as const),
          })
          if (rows.length >= BATCH_LIMIT) break
        }
        added += await insertRows(rows)
      }
      added += await insertRows(await backfillOlder(client, accountId, limit, box.exists))
      if (maxUid > 0) await backfillTrust(client, accountId, maxUid)
      await refreshAttentionFlags(client, accountId)

      await db
        .update(accounts)
        .set({ uidValidity: validity, lastUid: maxUid, lastSyncAt: new Date(), lastError: null })
        .where(eq(accounts.id, accountId))
    } finally {
      lock.release()
    }
    await client.logout()
  } catch (e) {
    await db.update(accounts).set({ lastError: errorText(e), lastSyncAt: new Date() }).where(eq(accounts.id, accountId))
    client.close()
    throw e
  } finally {
    syncing.delete(accountId)
  }
  if (added > 0) {
    const [{ enqueueAnalysis }, { enqueueAutomation }] = await Promise.all([import("@/lib/ai/queue"), import("@/lib/automation/engine")])
    enqueueAnalysis()
    enqueueAutomation()
  }
  return { added, skipped: false }
}

async function insertRows(rows: SyncRow[]) {
  let added = 0
  for (let i = 0; i < rows.length; i += 50) {
    const res = await db.insert(messages).values(rows.slice(i, i + 50)).onConflictDoNothing().returning({ id: messages.id })
    added += res.length
  }
  return added
}

/** 同步全部邮箱；due 为 true 时只同步按各自间隔已到期的邮箱（自动同步用）。 */
export async function syncAll(opts?: { due?: boolean }) {
  await ready()
  const now = Date.now()
  const list = (await db.select().from(accounts)).filter((a) => {
    if (!opts?.due) return true
    const { intervalMinutes } = syncOf(a)
    return intervalMinutes > 0 && (!a.lastSyncAt || now - a.lastSyncAt.getTime() >= intervalMinutes * 60_000 - 5_000)
  })
  const results = await Promise.allSettled(list.map((a) => syncAccount(a.id)))
  return results.map((r, i) => ({
    accountId: list[i].id,
    ok: r.status === "fulfilled",
    added: r.status === "fulfilled" ? r.value.added : 0,
    error: r.status === "rejected" ? errorText(r.reason) : null,
  }))
}

/** 把本地的已读、星标、已回复状态写回 IMAP 服务器。 */
export async function pushFlags(messageIds: number[], change: { seen?: boolean; flagged?: boolean; answered?: boolean }) {
  await ready()
  const rows = await db.select().from(messages).where(inArray(messages.id, messageIds))
  const byAccount = Map.groupBy(rows, (r) => r.accountId)
  for (const [accountId, list] of byAccount) {
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) })
    if (!account) continue
    const client = imapClient(configOf(account))
    try {
      await client.connect()
      const lock = await client.getMailboxLock("INBOX")
      try {
        const uids = list.map((m) => m.uid).join(",")
        for (const [flag, value] of [
          ["\\Seen", change.seen],
          ["\\Flagged", change.flagged],
          ["\\Answered", change.answered],
        ] as const) {
          if (value === undefined) continue
          if (value) await client.messageFlagsAdd(uids, [flag], { uid: true })
          else await client.messageFlagsRemove(uids, [flag], { uid: true })
        }
      } finally {
        lock.release()
      }
      await client.logout()
    } catch {
      client.close()
    }
  }
}

export interface OutgoingMail {
  to: string
  cc?: string
  subject: string
  text: string
  inReplyTo?: string | null
  references?: string | null
  /** 被回复邮件的本地 id：发送成功后标记为已回复，需要关注的邮件随之算作已处理 */
  replyToId?: number | null
}

export async function sendMail(accountId: number, mail: OutgoingMail) {
  await ready()
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) })
  if (!account) throw new Error("账户不存在")
  const cfg = configOf(account)
  const from = account.name ? `"${account.name}" <${account.email}>` : account.email
  const info = await smtpTransport(cfg).sendMail({
    from,
    to: mail.to,
    cc: mail.cc || undefined,
    subject: mail.subject,
    text: mail.text,
    inReplyTo: mail.inReplyTo ?? undefined,
    references: mail.references ?? undefined,
  })
  // 发过信的地址视为往来联系人，之后来自这些地址的邮件可自动加载远程图片
  await addContacts(addressesIn([mail.to, mail.cc].join(","))).catch(() => {})
  if (mail.replyToId) await markAnswered(mail.replyToId)
  return { messageId: info.messageId }
}

/** 回复成功后：本地标记已回复，需要关注且未处理的邮件记为已处理，并把 \Answered 标记写回服务器。 */
async function markAnswered(id: number) {
  const m = await db.query.messages.findFirst({ where: eq(messages.id, id), columns: { attention: true, doneAt: true } })
  if (!m) return
  await db
    .update(messages)
    .set({ answered: true, ...(m.attention && !m.doneAt ? { doneAt: new Date(), snoozeUntil: null } : {}) })
    .where(eq(messages.id, id))
  void pushFlags([id], { answered: true })
}

/**
 * 增量同步只拉新邮件，已有邮件的标记不会更新。关注队列里未处理的邮件数量很少，
 * 每次同步重新读取它们的 \Answered 标记，在其他客户端回复过的邮件随之记为已处理。
 */
async function refreshAttentionFlags(client: ImapFlow, accountId: number) {
  const rows = await db
    .select({ id: messages.id, uid: messages.uid })
    .from(messages)
    .where(
      and(
        eq(messages.accountId, accountId),
        eq(messages.mailbox, "INBOX"),
        eq(messages.attention, true),
        eq(messages.answered, false),
        isNull(messages.doneAt),
        gte(messages.date, new Date(Date.now() - 7 * 86_400_000))
      )
    )
    .limit(BATCH_LIMIT)
  if (!rows.length) return
  const byUid = new Map(rows.map((r) => [r.uid, r.id]))
  const answered: number[] = []
  for await (const msg of client.fetch(rows.map((r) => r.uid).join(","), { uid: true, flags: true }, { uid: true })) {
    const id = byUid.get(msg.uid)
    if (id && msg.flags?.has("\\Answered")) answered.push(id)
  }
  if (answered.length) await db.update(messages).set({ answered: true, doneAt: new Date(), snoozeUntil: null }).where(inArray(messages.id, answered))
}
