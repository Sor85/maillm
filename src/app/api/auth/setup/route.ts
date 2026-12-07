import { NextResponse } from "next/server"
import { z } from "zod"
import { handle, json } from "@/lib/api"
import { MIN_PASSWORD_LENGTH, authMode, setInitialPassword } from "@/lib/auth"
import { withSession } from "@/lib/session-cookie"

const body = z.object({ password: z.string().min(MIN_PASSWORD_LENGTH, `密码至少 ${MIN_PASSWORD_LENGTH} 位`).max(256) })

/** 首次使用设置访问密码；已设置（含环境变量）后拒绝。设置成功即登录。 */
export const POST = handle(async (req: Request) => {
  if ((await authMode()) !== "unset") return json({ error: "访问密码已设置" }, { status: 409 })
  const parsed = body.safeParse(await req.json())
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "密码不合法" }, { status: 400 })
  await setInitialPassword(parsed.data.password)
  return withSession(req, NextResponse.json({ ok: true }))
})
