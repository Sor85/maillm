import { encrypt } from "@/lib/crypto"
import { accounts, db, ready } from "@/lib/db"
import { handle, json } from "@/lib/api"
import { syncAccount, testConnection } from "@/lib/mail/client"
import { listAccounts } from "@/lib/queries"
import { accountInput } from "@/lib/validators"


export const GET = handle(async () => json(await listAccounts()))

export const POST = handle(async (req: Request) => {
  await ready()
  const input = accountInput.parse(await req.json())
  const username = input.username || input.email
  const check = await testConnection({ ...input, username })
  if (check.imap || check.smtp) return json({ error: "连接测试未通过", check }, { status: 422 })
  const existing = await db.select({ color: accounts.color }).from(accounts)
  const [row] = await db
    .insert(accounts)
    .values({
      ...input,
      name: input.name || input.email.split("@")[0],
      username,
      password: encrypt(input.password),
      color: existing.length % 8,
    })
    .returning({ id: accounts.id })
  void syncAccount(row.id).catch(() => {})
  return json({ id: row.id }, { status: 201 })
})
