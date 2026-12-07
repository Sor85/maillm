import { handle, json } from "@/lib/api"
import { testConnection } from "@/lib/mail/client"
import { accountInput } from "@/lib/validators"

export const POST = handle(async (req: Request) => {
  const input = accountInput.parse(await req.json())
  const check = await testConnection({ ...input, username: input.username || input.email })
  return json({ ok: !check.imap && !check.smtp, check })
})
