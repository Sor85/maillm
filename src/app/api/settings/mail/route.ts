import { z } from "zod"
import { handle, json } from "@/lib/api"
import { normalizeTrusted } from "@/lib/mail/trust"
import { getMailSettings, updateMailSettings } from "@/lib/settings"

export const GET = handle(async () => json(await getMailSettings()))

// 名单支持整体替换，也支持单条添加或移除，邮件详情里「信任此发件人」只需提交一条
const patch = z.object({
  remoteImages: z.enum(["block", "trusted", "always"]).optional(),
  trustedSenders: z.array(z.string()).optional(),
  trust: z.string().optional(),
  untrust: z.string().optional(),
})

export const PUT = handle(async (req: Request) => {
  const body = patch.parse(await req.json())
  const current = await getMailSettings()
  let list = body.trustedSenders ?? current.trustedSenders
  if (body.trust !== undefined) {
    const entry = normalizeTrusted(body.trust)
    if (!entry) return json({ error: "请输入完整邮箱地址或域名，例如 news@example.com 或 example.com" }, { status: 400 })
    list = [entry, ...list.filter((t) => t !== entry)]
  }
  if (body.untrust !== undefined) list = list.filter((t) => t !== body.untrust)
  const trustedSenders = [...new Set(list.map(normalizeTrusted).filter((t): t is string => !!t))]
  return json(await updateMailSettings({ trustedSenders, ...(body.remoteImages ? { remoteImages: body.remoteImages } : {}) }))
})
