import "server-only"

import { ImapFlow } from "imapflow"
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser"
import nodemailer from "nodemailer"
import { and, eq, inArray } from "drizzle-orm"
import { decrypt } from "@/lib/crypto"
import { accounts, db, messages, ready, type Account } from "@/lib/db"
import { buildUnsubscribeInfo } from "@/lib/unsubscribe/parse"

const FIRST_SYNC_LIMIT = Number(process.env.MAILLM_FIRST_SYNC_LIMIT ?? 200)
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
    clientInfo: { name: "MailLM", version: "0.1.0" },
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
    unsubscribe: buildUnsubscribeInfo({
      header: rawHeader(parsed, "list-unsubscribe"),
      post: rawHeader(parsed, "list-unsubscribe-post"),
      html,
      text: parsed.text,
    }),
  }
}

const globalSync = globalThis as unknown as { __maillmSyncing?: Set<number> }
const syncing = (globalSync.__maillmSyncing ??= new Set())

export function isSyncing(accountId: number) {
  return syncing.has(accountId)
}

/** 增量拉取 INBOX 新邮件：首次只取最近 FIRST_SYNC_LIMIT 封，之后按 UID 续拉。 */
export async function syncAccount(accountId: number) {
  await ready()
  if (syncing.has(accountId)) return { added: 0, skipped: true }
  syncing.add(accountId)
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) })
  if (!account) {
    syncing.delete(accountId)
    throw new Error("账户不存在")
  }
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
      const lastUid = fresh ? 0 : account.lastUid
      let range: string
      let byUid: boolean
      if (lastUid === 0) {
        if (box.exists === 0) range = ""
        else range = `${Math.max(1, box.exists - FIRST_SYNC_LIMIT + 1)}:*`
        byUid = false
      } else {
        range = `${lastUid + 1}:*`
        byUid = true
      }

      let maxUid = lastUid
      if (range) {
        const rows: ReturnType<typeof toRow>[] = []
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
          rows.push(toRow(accountId, msg.uid, msg.flags, parsed, internal))
          if (rows.length >= BATCH_LIMIT) break
        }
        for (let i = 0; i < rows.length; i += 50) {
          const chunk = rows.slice(i, i + 50)
          const res = await db.insert(messages).values(chunk).onConflictDoNothing().returning({ id: messages.id })
          added += res.length
        }
      }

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
    const { enqueueAnalysis } = await import("@/lib/ai/queue")
    enqueueAnalysis()
  }
  return { added, skipped: false }
}

export async function syncAll() {
  await ready()
  const list = await db.select({ id: accounts.id }).from(accounts)
  const results = await Promise.allSettled(list.map((a) => syncAccount(a.id)))
  return results.map((r, i) => ({
    accountId: list[i].id,
    ok: r.status === "fulfilled",
    added: r.status === "fulfilled" ? r.value.added : 0,
    error: r.status === "rejected" ? errorText(r.reason) : null,
  }))
}

/** 把本地的已读、星标状态写回 IMAP 服务器。 */
export async function pushFlags(messageIds: number[], change: { seen?: boolean; flagged?: boolean }) {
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
  return { messageId: info.messageId }
}
