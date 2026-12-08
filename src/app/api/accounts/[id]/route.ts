import { eq } from "drizzle-orm"
import { removeCustomAvatar } from "@/lib/avatars"
import { encrypt } from "@/lib/crypto"
import { accounts, db, ready } from "@/lib/db"
import { handle, idOf, json } from "@/lib/api"
import { syncAccount } from "@/lib/mail/client"
import { syncOf } from "@/lib/settings"
import { accountInput } from "@/lib/validators"

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/accounts/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const patch = accountInput.partial().parse(await req.json())
  const { password, ...rest } = patch
  const before = await db.query.accounts.findFirst({ where: eq(accounts.id, id) })
  if (!before) return json({ error: "账户不存在" }, { status: 404 })
  await db
    .update(accounts)
    .set({ ...rest, ...(password ? { password: encrypt(password) } : {}) })
    .where(eq(accounts.id, id))
  // 同步数量调大后立即在后台同步一次，补拉更早的邮件
  if (rest.syncLimit !== undefined && rest.syncLimit > syncOf(before).limit) void syncAccount(id).catch((e) => console.error("[maillm] backfill sync failed", e))
  return json({ ok: true })
})

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/accounts/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  await db.delete(accounts).where(eq(accounts.id, id))
  await removeCustomAvatar(id)
  return json({ ok: true })
})
