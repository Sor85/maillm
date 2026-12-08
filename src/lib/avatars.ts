import "server-only"

import { createHash } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

/**
 * 邮箱账户头像：用户上传的自定义头像优先，其次自动获取（QQ 号邮箱取 QQ 头像，其余查 Gravatar）。
 * IMAP 授权码接入拿不到 Gmail / Outlook 等平台的账号头像（需 OAuth），这类账号未上传时回退为字母头像。
 * 自动获取的结果按邮箱哈希落盘缓存 7 天，未命中同样缓存，过期后刷新失败时继续使用旧文件。
 */
const DIR = path.resolve(process.env.MAILLM_DATA_DIR ?? "data", "avatars")
const TTL = 7 * 86_400_000
export const MAX_AVATAR_BYTES = 1024 * 1024
/** 自动获取头像的版本：调整来源或尺寸时加一，缓存文件名与头像地址随之变化，旧缓存全部失效 */
export const AUTO_AVATAR_VERSION = 2

const customFile = (id: number) => path.join(DIR, `account-${id}`)
const autoKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex")

/** 按文件头识别图片格式，只接受常见位图，不接受 SVG（可内嵌脚本） */
export function imageType(buf: Uint8Array): string | null {
  const hex = Buffer.from(buf.subarray(0, 12)).toString("hex")
  if (hex.startsWith("89504e47")) return "image/png"
  if (hex.startsWith("ffd8ff")) return "image/jpeg"
  if (hex.startsWith("47494638")) return "image/gif"
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57454250") return "image/webp"
  return null
}

/** 自定义头像的修改时间，用作头像地址的版本号；未上传时返回 null */
export async function customAvatarVersion(id: number) {
  try {
    return Math.floor((await fs.stat(customFile(id))).mtimeMs)
  } catch {
    return null
  }
}

export async function saveCustomAvatar(id: number, buf: Uint8Array) {
  await fs.mkdir(DIR, { recursive: true })
  await fs.writeFile(customFile(id), buf)
}

export async function removeCustomAvatar(id: number) {
  await fs.rm(customFile(id), { force: true })
}

// 头像在侧栏按约 1.3 倍放大裁切，高分屏 40px 显示需要 100px 以上；QQ 可选 40/100/140/640，取 640
function sources(email: string) {
  const addr = email.trim().toLowerCase()
  const list: string[] = []
  const qq = /^([1-9]\d{4,11})@(qq|vip\.qq|foxmail)\.com$/.exec(addr)
  if (qq) list.push(`https://q1.qlogo.cn/g?b=qq&nk=${qq[1]}&s=640`)
  list.push(`https://www.gravatar.com/avatar/${autoKey(addr)}?s=256&d=404`)
  return list
}

async function fetchAuto(email: string) {
  for (const url of sources(email)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) continue
      const buf = new Uint8Array(await res.arrayBuffer())
      if (buf.length > 0 && buf.length <= MAX_AVATAR_BYTES && imageType(buf)) return buf
    } catch {}
  }
  return null
}

async function readFresh(file: string) {
  try {
    const stat = await fs.stat(file)
    return { fresh: Date.now() - stat.mtimeMs < TTL, buf: stat.size > 0 ? new Uint8Array(await fs.readFile(file)) : null }
  } catch {
    return null
  }
}

/** 读取账户头像：自定义 → 自动获取缓存 → 外部获取；都没有时返回 null */
export async function readAvatar(id: number, email: string) {
  try {
    return new Uint8Array(await fs.readFile(customFile(id)))
  } catch {}
  const file = path.join(DIR, `auto-v${AUTO_AVATAR_VERSION}-${autoKey(email)}`)
  const cached = await readFresh(file)
  if (cached?.fresh) return cached.buf
  const buf = await fetchAuto(email)
  if (!buf && cached) {
    // 刷新失败沿用旧结果，并重置计时避免每次请求都访问外部服务
    const now = new Date()
    await fs.utimes(file, now, now)
    return cached.buf
  }
  await fs.mkdir(DIR, { recursive: true })
  // 空文件表示未命中
  await fs.writeFile(file, buf ?? new Uint8Array())
  return buf
}
