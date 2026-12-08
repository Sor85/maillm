import { eq } from "drizzle-orm"
import { accounts, db, ready } from "@/lib/db"
import { fail, handle, idOf, json } from "@/lib/api"
import { MAX_AVATAR_BYTES, imageType, readAvatar, removeCustomAvatar, saveCustomAvatar } from "@/lib/avatars"

// 地址带版本号（自定义头像修改时间），内容变化即换地址，可长期缓存
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/accounts/[id]/avatar">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const [row] = await db.select({ email: accounts.email }).from(accounts).where(eq(accounts.id, id))
  const buf = row && (await readAvatar(id, row.email))
  if (!buf) return new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=3600" } })
  return new Response(buf as Uint8Array<ArrayBuffer>, {
    headers: { "Content-Type": imageType(buf) ?? "application/octet-stream", "Cache-Control": "private, max-age=604800" },
  })
})

/** 上传自定义头像：请求体为图片原始字节 */
export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/accounts/[id]/avatar">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const buf = new Uint8Array(await req.arrayBuffer())
  if (buf.length > MAX_AVATAR_BYTES) return fail(new Error("头像不能超过 1MB"), 413)
  if (!imageType(buf)) return fail(new Error("仅支持 PNG、JPEG、GIF、WebP 图片"), 415)
  const [row] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, id))
  if (!row) return fail(new Error("邮箱账户不存在"), 404)
  await saveCustomAvatar(id, buf)
  return json({ ok: true })
})

/** 移除自定义头像，恢复自动获取 */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/accounts/[id]/avatar">) => {
  const id = idOf((await ctx.params).id)
  await removeCustomAvatar(id)
  return json({ ok: true })
})
