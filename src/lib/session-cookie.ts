import "server-only"

import { NextResponse } from "next/server"
import { SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken, isSecureRequest } from "./session"

export function withSession(req: Request, res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  })
  return res
}

export function withoutSession(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
  return res
}
