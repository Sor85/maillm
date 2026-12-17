import "server-only"

import { simpleParser } from "mailparser"
import { eq } from "drizzle-orm"
import { accounts, db, messages, ready } from "@/lib/db"
import { configOf, imapClient } from "@/lib/mail/client"

export interface InlinePart {
  contentType: string
  content: Buffer
}

type Parts = Map<string, InlinePart>

const TTL = 10 * 60_000
const MAX_ENTRIES = 20
/** 同一封邮件的多张内嵌图片共用一次 IMAP 拉取，最近查看的若干封短暂缓存在内存里 */
const cache = new Map<number, { at: number; parts: Promise<Parts> }>()

function normalize(cid: string) {
  return cid.trim().replace(/^<|>$/g, "").toLowerCase()
}

async function loadParts(messageId: number): Promise<Parts> {
  await ready()
  const m = await db.query.messages.findFirst({ where: eq(messages.id, messageId), columns: { accountId: true, uid: true, mailbox: true } })
  if (!m) throw new Error("邮件不存在")
  const account = await db.query.accounts.findFirst({ where: eq(accounts.id, m.accountId) })
  if (!account) throw new Error("账户不存在")
  const client = imapClient(configOf(account))
  let source: Buffer | undefined
  try {
    await client.connect()
    const lock = await client.getMailboxLock(m.mailbox)
    try {
      const msg = await client.fetchOne(String(m.uid), { source: true }, { uid: true })
      source = msg ? msg.source : undefined
    } finally {
      lock.release()
    }
    await client.logout()
  } catch (e) {
    client.close()
    throw e
  }
  if (!source) throw new Error("服务器上找不到这封邮件")
  const parsed = await simpleParser(source, { skipImageLinks: true, skipHtmlToText: true, skipTextToHtml: true, skipTextLinks: true })
  const parts: Parts = new Map()
  for (const a of parsed.attachments) {
    if (!a.contentType.startsWith("image/")) continue
    const part = { contentType: a.contentType, content: a.content }
    // 正文按 Content-ID 引用；少数发件方直接写 cid:文件名，文件名作为后备
    if (a.cid) parts.set(normalize(a.cid), part)
    if (a.filename && !parts.has(normalize(a.filename))) parts.set(normalize(a.filename), part)
  }
  return parts
}

/** 取邮件正文里 `cid:` 引用的内嵌图片；邮件同步时只存了 HTML，图片按需从 IMAP 读取。 */
export async function inlineImage(messageId: number, cid: string) {
  const now = Date.now()
  for (const [k, v] of cache) if (now - v.at > TTL) cache.delete(k)
  let entry = cache.get(messageId)
  if (!entry) {
    entry = { at: now, parts: loadParts(messageId) }
    // 拉取失败不缓存，下次请求重试
    entry.parts.catch(() => cache.delete(messageId))
    cache.set(messageId, entry)
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!)
  }
  return (await entry.parts).get(normalize(cid)) ?? null
}
