import "server-only"

import dns from "node:dns/promises"
import net from "node:net"

function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    )
  }
  const v6 = ip.toLowerCase()
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7))
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80")
}

const cache = new Map<string, boolean>()

/**
 * 退订链接来自外部邮件，属于不可信输入：只允许 http(s) 访问公网地址，
 * 防止借退订请求访问本机或局域网服务。
 */
export async function isPublicUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (cache.has(host)) return cache.get(host)!
  let ok: boolean
  if (net.isIP(host)) ok = !isPrivateIp(host)
  else if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) ok = false
  else {
    try {
      const addrs = await dns.lookup(host, { all: true })
      ok = addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address))
    } catch {
      ok = false
    }
  }
  cache.set(host, ok)
  return ok
}
