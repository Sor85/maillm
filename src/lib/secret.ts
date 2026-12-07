import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

// 主密钥：优先读 MAILLM_SECRET；未设置时在数据目录生成一份并持久化，保证重启后仍能解密与验证会话。
// 不引入 server-only：proxy 也需要读取它来校验会话签名。
function loadKey(): Buffer {
  const env = process.env.MAILLM_SECRET
  if (env) return crypto.createHash("sha256").update(env).digest()
  const file = path.resolve(process.env.MAILLM_DATA_DIR ?? "data", ".secret")
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, crypto.randomBytes(32).toString("base64"), {
      mode: 0o600,
    })
  }
  return Buffer.from(fs.readFileSync(file, "utf8").trim(), "base64")
}

let key: Buffer | undefined
export const masterKey = () => (key ??= loadKey())

/**
 * 会话纪元：数据目录下的随机标记，参与会话签名；修改密码时重新生成，使所有旧会话失效。
 * 用文件而非数据库存储，proxy 无需连库即可读取；按修改时间缓存，避免每个请求都读文件。
 */
const epochFile = () => path.resolve(process.env.MAILLM_DATA_DIR ?? "data", ".session")
let epoch: { value: string; mtime: number } | undefined

export function sessionEpoch() {
  const file = epochFile()
  if (!fs.existsSync(file)) return rotateSessionEpoch()
  const mtime = fs.statSync(file).mtimeMs
  if (!epoch || epoch.mtime !== mtime) epoch = { value: fs.readFileSync(file, "utf8").trim(), mtime }
  return epoch.value
}

export function rotateSessionEpoch() {
  const file = epochFile()
  const value = crypto.randomBytes(16).toString("base64url")
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, value, { mode: 0o600 })
  epoch = { value, mtime: fs.statSync(file).mtimeMs }
  return value
}
