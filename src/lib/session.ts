import crypto from "node:crypto"
import { masterKey, sessionEpoch } from "./secret"

/**
 * 会话 Cookie：`过期时间戳.签名`，签名为主密钥对「过期时间 + 凭据标记」的 HMAC。
 * 只依赖主密钥、环境变量与数据目录中的会话纪元文件，proxy 无需查库即可校验；不引入 server-only，供 proxy 导入。
 * 凭据标记随 MAILLM_PASSWORD 与会话纪元变化：修改环境变量密码或在设置中改密码后，旧会话全部失效。
 */
export const SESSION_COOKIE = "maillm_session"
export const SESSION_MAX_AGE = 30 * 24 * 3600

function credentialTag() {
  const env = process.env.MAILLM_PASSWORD
  const source = env ? `env:${crypto.createHash("sha256").update(env).digest("base64url").slice(0, 16)}` : "stored"
  return `${source}.${sessionEpoch()}`
}

function sign(exp: number) {
  return crypto.createHmac("sha256", masterKey()).update(`${exp}.${credentialTag()}`).digest("base64url")
}

export function createSessionToken(now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_MAX_AGE
  return `${exp}.${sign(exp)}`
}

export function verifySessionToken(token?: string | null) {
  if (!token) return false
  const [rawExp, sig] = token.split(".")
  const exp = Number(rawExp)
  if (!Number.isInteger(exp) || !sig || exp * 1000 < Date.now()) return false
  const expected = Buffer.from(sign(exp))
  const given = Buffer.from(sig)
  return expected.length === given.length && crypto.timingSafeEqual(expected, given)
}

/** 反向代理或直连 HTTPS 时才给 Cookie 加 Secure，局域网 HTTP 访问仍可登录。 */
export function isSecureRequest(req: Request) {
  return req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:"
}
