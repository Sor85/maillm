import "server-only"

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

// 密钥优先读 MAILLM_SECRET；未设置时在数据目录生成一份并持久化，
// 保证重启后仍能解密已保存的邮箱密码和 API Key。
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
const getKey = () => (key ??= loadKey())

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".")
}

export function decrypt(payload: string): string {
  const [iv, tag, data] = payload.split(".").map((s) => Buffer.from(s, "base64"))
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
}
