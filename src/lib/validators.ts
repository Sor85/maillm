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
  /** 自动同步间隔（分钟），0 关闭 */
  syncInterval: z.number().int().min(0).max(1440).optional(),
  /** 同步收件箱最近的邮件数 */
  syncLimit: z.number().int().min(20).max(20000).optional(),
})
