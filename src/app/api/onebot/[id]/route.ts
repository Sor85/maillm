import { and, eq } from "drizzle-orm"
import { handle, idOf } from "@/lib/api"
import { channels, db, ready } from "@/lib/db"
import { readConfig } from "@/lib/automation/channels"
import { handleOneBot, verifyOneBot } from "@/lib/automation/runtime"

/**
 * OneBot v11 HTTP 上报入口。OneBot 实现无法登录，此路径在 proxy 中放行，
 * 由通道配置的上报签名密钥或 Access Token 鉴权；未开启交互或校验失败一律 401。
 * 先返回 204 再异步处理，避免 AI 回复耗时导致 OneBot 上报超时重发。
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/onebot/[id]">) => {
  await ready()
  const id = idOf((await ctx.params).id)
  const c = await db.query.channels.findFirst({
    where: and(eq(channels.id, id), eq(channels.type, "onebot"), eq(channels.enabled, true), eq(channels.interactive, true)),
  })
  const raw = await req.text()
  if (!c || !verifyOneBot(readConfig(c), raw, req.headers, new URL(req.url))) return new Response(null, { status: 401 })
  let event: Parameters<typeof handleOneBot>[1]
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response(null, { status: 400 })
  }
  void handleOneBot(c, event).catch((e) => console.error("[maillm] onebot event failed", e))
  return new Response(null, { status: 204 })
})
