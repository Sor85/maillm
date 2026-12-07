import type { UnsubscribeInfo } from "@/lib/db/schema"

const LINK_TEXT =
  /unsubscribe|opt[\s-]?out|退订|取消订阅|退阅|不再接收|管理订阅|订阅设置|manage\s+(your\s+)?(email\s+)?(preferences|subscriptions?)|email\s+preferences|abbestellen|désinscri|desuscrib/i
const LINK_HREF = /unsub|opt-?out|optout|unsubscribe|preferences|subscription/i

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
}

/** 解析 RFC 2369 List-Unsubscribe 与 RFC 8058 List-Unsubscribe-Post 头。 */
export function parseListUnsubscribe(header?: string | null, post?: string | null) {
  const http: string[] = []
  const mailto: string[] = []
  if (header) {
    for (const m of header.matchAll(/<\s*([^>]+?)\s*>/g)) {
      const url = m[1].replace(/\s+/g, "")
      if (/^https?:/i.test(url)) http.push(url)
      else if (/^mailto:/i.test(url)) mailto.push(url)
    }
  }
  const oneClick = !!post && /List-Unsubscribe\s*=\s*One-Click/i.test(post) && http.some((u) => u.startsWith("https:"))
  return { http, mailto, oneClick }
}

/** 从正文 HTML 中找出疑似退订链接，按可信度排序（链接文字命中优先于 href 命中）。 */
export function findBodyUnsubscribeLinks(html?: string | null, text?: string | null) {
  const strong: string[] = []
  const weak: string[] = []
  if (html) {
    for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
      const href = decodeEntities(m[2].trim())
      if (!/^https?:/i.test(href)) continue
      const label = m[3].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
      if (LINK_TEXT.test(label)) strong.push(href)
      else if (LINK_HREF.test(href)) weak.push(href)
    }
  }
  if (!html && text) {
    for (const m of text.matchAll(/https?:\/\/[^\s<>()"']+/g)) {
      if (LINK_HREF.test(m[0])) weak.push(m[0])
    }
  }
  return [...new Set([...strong, ...weak])].slice(0, 5)
}

export function buildUnsubscribeInfo(input: {
  header?: string | null
  post?: string | null
  html?: string | null
  text?: string | null
}): UnsubscribeInfo | null {
  const list = parseListUnsubscribe(input.header, input.post)
  const bodyLinks = findBodyUnsubscribeLinks(input.html, input.text)
  if (!list.http.length && !list.mailto.length && !bodyLinks.length) return null
  return { ...list, bodyLinks }
}

export function unsubscribeMethods(info?: UnsubscribeInfo | null) {
  if (!info) return []
  const methods: ("one-click" | "mailto" | "browser")[] = []
  if (info.oneClick) methods.push("one-click")
  if (info.mailto.length) methods.push("mailto")
  if (info.http.length || info.bodyLinks.length) methods.push("browser")
  return methods
}
