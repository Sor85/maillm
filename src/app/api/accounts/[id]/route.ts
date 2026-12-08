import { eq } from "drizzle-orm"
import { removeCustomAvatar } from "@/lib/avatars"
import { encrypt } from "@/lib/crypto"
import { accounts, db, ready } from "@/lib/db"
import { handle, idOf, json } from "@/lib/api"
import { accountInput } from "@/lib/validators"

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/accounts/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const patch = accountInput.partial().parse(await req.json())
  const { password, ...rest } = patch
  await db
    .update(accounts)
    .set({ ...rest, ...(password ? { password: encrypt(password) } : {}) })
    .where(eq(accounts.id, id))
  return json({ ok: true })
})

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/accounts/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  await db.delete(accounts).where(eq(accounts.id, id))
  await removeCustomAvatar(id)
  return json({ ok: true })
})
