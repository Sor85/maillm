import { handle, idOf, json } from "@/lib/api"
import { inlineImage } from "@/lib/mail/inline"

/** 邮件正文里 `cid:` 引用的内嵌图片，按 ?cid= 查找。 */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/messages/[id]/inline">) => {
  const id = idOf((await ctx.params).id)
  const cid = new URL(req.url).searchParams.get("cid")
  if (!cid) return json({ error: "缺少 cid" }, { status: 400 })
  const part = await inlineImage(id, cid)
  if (!part) return json({ error: "内嵌图片不存在" }, { status: 404 })
  return new Response(new Uint8Array(part.content), {
    headers: {
      "Content-Type": part.contentType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      // 图片可能是 SVG：直接打开时禁止其中的脚本和外部资源
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  })
})
