import { z } from "zod"

export const accountInput = z.object({
  name: z.string().trim().default(""),
  email: z.email(),
  provider: z.string().default("custom"),
  username: z.string().trim().optional(),
  password: z.string().min(1),
  imapHost: z.string().trim().min(1),
  imapPort: z.coerce.number().int().positive(),
  imapSecure: z.boolean(),
  smtpHost: z.string().trim().min(1),
  smtpPort: z.coerce.number().int().positive(),
  smtpSecure: z.boolean(),
})
