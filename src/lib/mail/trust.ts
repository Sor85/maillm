/** 远程图片加载策略与可信发件人判定中前后端共用的部分。 */

export type RemoteImageMode = "block" | "trusted" | "always"
export type SenderAuth = "pass" | "fail" | "none"
export type TrustReason = "list" | "contact" | "auth"

export const TRUST_REASON_LABEL: Record<TrustReason, string> = {
  list: "可信名单",
  contact: "往来联系人",
  auth: "发件域名已认证",
}

/** 标准化名单条目：完整地址或域名，去掉 @ 前缀与空白；格式不对返回 null。 */
export function normalizeTrusted(raw: string) {
  const s = raw.trim().toLowerCase().replace(/^@/, "")
  if (!s || /\s/.test(s)) return null
  if (s.includes("@")) return /^[^@]+@[^@]+\.[^@]+$/.test(s) ? s : null
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : null
}

/** 名单条目为完整地址时精确匹配，为域名时同时匹配其子域名。 */
export function matchesTrusted(address: string, list: string[]) {
  const addr = address.toLowerCase()
  const domain = addr.split("@")[1] ?? ""
  return list.some((t) => (t.includes("@") ? t === addr : domain === t || domain.endsWith(`.${t}`)))
}

function aligned(a: string, b: string) {
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`)
}

/**
 * 根据收件服务器写入的 Authentication-Results 判断发件域名是否可信。
 * DKIM 签名域或 SPF 校验域与 From 域名对齐（含子域名）且通过才算 pass，等同 DMARC 的宽松对齐；
 * DMARC 结论为 pass 时直接采信。只应传入最上方一条记录，下方的记录可能由发件方伪造。
 */
export function senderAuthOf(header: string | null | undefined, fromAddress: string): SenderAuth {
  if (!header) return "none"
  const from = fromAddress.toLowerCase().split("@")[1]
  if (!from) return "none"
  const results = header
    .toLowerCase()
    .split(";")
    .slice(1)
    .map((part) => part.trim())
    .filter((part) => part && !/^none\b/.test(part))
  if (!results.length) return "none"
  for (const r of results) {
    if (/^dmarc=pass\b/.test(r)) return "pass"
    const dkim = r.match(/^dkim=pass\b.*?\bheader\.(?:d|i)=@?([a-z0-9.-]+)/)
    if (dkim && aligned(dkim[1], from)) return "pass"
    const spf = r.match(/^spf=pass\b.*?\bsmtp\.(?:mailfrom|from)=(?:[^@\s;]*@)?([a-z0-9.-]+)/)
    if (spf && aligned(spf[1], from)) return "pass"
  }
  return "fail"
}

/** 从「姓名 <a@b>, c@d」这类收件人文本里取出地址。 */
export function addressesIn(text: string | null | undefined) {
  return [...new Set((text ?? "").toLowerCase().match(/[^\s<>,;"']+@[^\s<>,;"']+\.[^\s<>,;"']+/g) ?? [])]
}
