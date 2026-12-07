import "server-only"

import crypto from "node:crypto"
import { promisify } from "node:util"
import { rotateSessionEpoch } from "@/lib/secret"
import { getSetting, setSetting } from "@/lib/settings"

const scrypt = promisify(crypto.scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

export const MIN_PASSWORD_LENGTH = 8

/**
 * 访问密码来源：env 为 MAILLM_PASSWORD（优先，界面不可修改）；
 * stored 为首次使用时设置、以 scrypt 哈希存在 settings 表的密码；unset 表示尚未设置，需强制设置。
 */
export type AuthMode = "env" | "stored" | "unset"

interface StoredAuth {
  /** scrypt$盐$哈希，均为 base64url */
  hash: string
}

async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16)
  const hash = await scrypt(password, salt, 32)
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`
}

async function matchesHash(password: string, stored: string) {
  const [, salt, hash] = stored.split("$")
  if (!salt || !hash) return false
  const expected = Buffer.from(hash, "base64url")
  const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length)
  return crypto.timingSafeEqual(expected, actual)
}

function equalsConstantTime(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest()
  const hb = crypto.createHash("sha256").update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

export async function authMode(): Promise<AuthMode> {
  if (process.env.MAILLM_PASSWORD) return "env"
  return (await getSetting<StoredAuth>("auth"))?.hash ? "stored" : "unset"
}

export async function verifyPassword(password: string) {
  const env = process.env.MAILLM_PASSWORD
  if (env) return equalsConstantTime(password, env)
  const stored = await getSetting<StoredAuth>("auth")
  return stored?.hash ? matchesHash(password, stored.hash) : false
}

/** 仅在尚未设置密码时可用，防止已设置后被他人覆盖。 */
export async function setInitialPassword(password: string) {
  if ((await authMode()) !== "unset") throw new Error("访问密码已设置")
  await setSetting<StoredAuth>("auth", { hash: await hashPassword(password) })
}

/** 修改界面设置的密码；成功后轮换会话纪元，所有已登录会话（含其他设备）失效。 */
export async function changePassword(current: string, next: string) {
  if ((await authMode()) !== "stored") throw new Error("当前密码由环境变量 MAILLM_PASSWORD 设置，无法在此修改")
  if (!(await verifyPassword(current))) return false
  await setSetting<StoredAuth>("auth", { hash: await hashPassword(next) })
  rotateSessionEpoch()
  return true
}

// 登录失败限流（进程内计数，重启清零）：同一来源 10 分钟内最多失败 5 次；
// 来源取自 X-Forwarded-For，可被客户端伪造，因此另设全部来源合计 30 次的全局上限
const WINDOW = 10 * 60_000
const MAX_FAILURES = 5
const MAX_GLOBAL_FAILURES = 30
const GLOBAL = "*"
const g = globalThis as unknown as { __maillmLoginFailures?: Map<string, { n: number; since: number }> }
const failures = (g.__maillmLoginFailures ??= new Map())

function failuresOf(key: string) {
  const f = failures.get(key)
  return f && Date.now() - f.since <= WINDOW ? f.n : 0
}

export function loginBlocked(ip: string) {
  return failuresOf(ip) >= MAX_FAILURES || failuresOf(GLOBAL) >= MAX_GLOBAL_FAILURES
}

export function recordLoginFailure(ip: string) {
  for (const key of [ip, GLOBAL]) {
    const f = failures.get(key)
    if (!f || Date.now() - f.since > WINDOW) failures.set(key, { n: 1, since: Date.now() })
    else f.n++
  }
}

export function clearLoginFailures(ip: string) {
  failures.delete(ip)
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local"
}
