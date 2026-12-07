import { format, formatDistanceToNowStrict, isThisYear, isToday, isYesterday } from "date-fns"
import { zhCN } from "date-fns/locale"

export function shortTime(input: Date | string | number) {
  const d = new Date(input)
  if (isToday(d)) return format(d, "HH:mm")
  if (isYesterday(d)) return "昨天"
  if (isThisYear(d)) return format(d, "M月d日")
  return format(d, "yyyy/M/d")
}

export function fullTime(input: Date | string | number) {
  return format(new Date(input), "yyyy年M月d日 EEEE HH:mm", { locale: zhCN })
}

export function ago(input: Date | string | number) {
  return formatDistanceToNowStrict(new Date(input), { locale: zhCN, addSuffix: true })
}

export function initials(name: string) {
  const clean = name.replace(/["'<>]/g, "").trim()
  if (!clean) return "?"
  if (/[一-鿿]/.test(clean[0])) return clean[0]
  const parts = clean.split(/[\s._@-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?"
}

export function hashHue(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % 360
}

export function domainOf(address?: string | null) {
  return address?.split("@")[1]?.toLowerCase() ?? null
}

/** 发件域名去掉常见的邮件子域，得到更可能有 favicon 的主域名。 */
export function brandDomain(source?: string | null, address?: string | null) {
  const d = source || domainOf(address)
  if (!d) return null
  const parts = d.split(".")
  const generic = ["mail", "email", "e", "em", "news", "newsletter", "info", "noreply", "no-reply", "mailer", "notifications", "notify", "service", "mg", "send", "bounce", "m", "edm", "marketing"]
  while (parts.length > 2 && generic.includes(parts[0])) parts.shift()
  return parts.join(".")
}
