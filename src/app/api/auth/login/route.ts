import { NextResponse } from "next/server"
import { z } from "zod"
import { handle, json } from "@/lib/api"
import { authMode, clearLoginFailures, clientIp, loginBlocked, recordLoginFailure, verifyPassword } from "@/lib/auth"
import { withSession } from "@/lib/session-cookie"

const body = z.object({ password: z.string().min(1).max(256) })

export const POST = handle(async (req: Request) => {
  if ((await authMode()) === "unset") return json({ error: "尚未设置访问密码", code: "AUTH_UNSET" }, { status: 409 })
  const ip = clientIp(req)
  if (loginBlocked(ip)) return json({ error: "失败次数过多，请 10 分钟后再试" }, { status: 429 })
  const { password } = body.parse(await req.json())
  if (!(await verifyPassword(password))) {
    recordLoginFailure(ip)
    return json({ error: "密码错误" }, { status: 401 })
  }
  clearLoginFailures(ip)
  return withSession(req, NextResponse.json({ ok: true }))
})
