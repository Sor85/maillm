import "server-only"

import { and, eq } from "drizzle-orm"
import { db, messages, type Message } from "@/lib/db"
import { getContacts, getMailSettings } from "@/lib/settings"
import { matchesTrusted, type RemoteImageMode, type TrustReason } from "@/lib/mail/trust"

/** 判定邮件发件人是否可信并给出依据：可信名单 > 往来联系人 > 发件域名认证。 */
export async function trustOf(m: Pick<Message, "fromAddress" | "senderAuth">): Promise<TrustReason | null> {
  const address = m.fromAddress.toLowerCase()
  if (!address) return null
  const { trustedSenders } = await getMailSettings()
  if (matchesTrusted(address, trustedSenders)) return "list"
  if ((await getContacts()).includes(address)) return "contact"
  const replied = await db.$count(messages, and(eq(messages.fromAddress, address), eq(messages.answered, true)))
  if (replied > 0) return "contact"
  if (m.senderAuth === "pass") return "auth"
  return null
}

/** 邮件详情中的远程图片策略：autoLoad 为 true 时直接加载，否则显示拦截提示。 */
export async function remoteImagePolicy(
  m: Pick<Message, "fromAddress" | "senderAuth">
): Promise<{ mode: RemoteImageMode; trust: TrustReason | null; autoLoad: boolean }> {
  const { remoteImages: mode } = await getMailSettings()
  const trust = mode === "trusted" ? await trustOf(m) : null
  return { mode, trust, autoLoad: mode === "always" || !!trust }
}
