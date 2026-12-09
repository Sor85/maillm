import { z } from "zod"
import { handle, json } from "@/lib/api"
import { sendMail } from "@/lib/mail/client"

const body = z.object({
  accountId: z.number().int(),
  to: z.string().min(3),
  cc: z.string().optional(),
  subject: z.string(),
  text: z.string().min(1),
  inReplyTo: z.string().nullable().optional(),
  references: z.string().nullable().optional(),
  replyToId: z.number().int().nullable().optional(),
})

export const POST = handle(async (req: Request) => {
  const { accountId, ...mail } = body.parse(await req.json())
  return json(await sendMail(accountId, mail))
})
