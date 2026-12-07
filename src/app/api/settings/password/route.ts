import { NextResponse } from "next/server"
import { z } from "zod"
import { handle, json } from "@/lib/api"
import { MIN_PASSWORD_LENGTH, authMode, changePassword, clientIp, loginBlocked, recordLoginFailure } from "@/lib/auth"
import { withSession } from "@/lib/session-cookie"

const body = z.object({
  current: z.string().min(1, "请输入当前密码").max(256),
  next: z.string().min(MIN_PASSWORD_LENGTH, `新密码至少 ${MIN_PASSWORD_LENGTH} 位`).max(256),
})

/**
 * 修改访问密码。位于 /api/settings 下，由 proxy 校验登录；当前密码错误计入登录失败限流。
 * 成功后其他会话全部失效，并给当前请求签发新会话，当前浏览器保持登录。
 */
export const POST = handle(async (req: Request) => {
  if ((await authMode()) === "env") return json({ error: "当前密码由环境变量 MAILLM_PASSWORD 设置，无法在此修改" }, { status: 409 })
  const ip = clientIp(req)
  if (loginBlocked(ip)) return json({ error: "失败次数过多，请 10 分钟后再试" }, { status: 429 })
  const parsed = body.safeParse(await req.json())
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "参数不合法" }, { status: 400 })
  const { current, next } = parsed.data
  if (current === next) return json({ error: "新密码不能与当前密码相同" }, { status: 400 })
  if (!(await changePassword(current, next))) {
    recordLoginFailure(ip)
    return json({ error: "当前密码错误" }, { status: 400 })
  }
  return withSession(req, NextResponse.json({ ok: true }))
})
