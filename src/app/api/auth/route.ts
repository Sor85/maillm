import { cookies } from "next/headers"
import { handle, json } from "@/lib/api"
import { authMode } from "@/lib/auth"
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session"

/** 登录页据此决定显示「设置密码」还是「登录」。 */
export const GET = handle(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  return json({ mode: await authMode(), authenticated: verifySessionToken(token) })
})
