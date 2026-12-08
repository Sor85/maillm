import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session"

// 未登录也可访问：登录页与鉴权接口；OneBot 上报入口由通道密钥自行鉴权
const PUBLIC = ["/login", "/api/auth", "/api/onebot"]

/**
 * 全站访问鉴权：未登录访问页面跳转登录页，访问接口返回 401。
 * 只校验会话签名，不查库；Route Handler 不再单独鉴权，因此 matcher 必须覆盖全部接口。
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  const authed = verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value)

  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    // 已登录再打开登录页时直接回首页
    if (authed && pathname === "/login") return NextResponse.redirect(new URL("/", req.url))
    return NextResponse.next()
  }
  if (authed) {
    // 设置已改为模态窗口：旧的 /settings?tab=xx 链接跳到首页并打开对应页签
    if (pathname === "/settings") {
      const url = new URL("/", req.url)
      url.searchParams.set("settings", req.nextUrl.searchParams.get("tab") ?? "accounts")
      if (req.nextUrl.searchParams.get("add") === "1") url.searchParams.set("add", "1")
      return NextResponse.redirect(url)
    }
    return NextResponse.next()
  }

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "未登录或登录已过期", code: "UNAUTHORIZED" }, { status: 401 })
  const login = new URL("/login", req.url)
  if (pathname !== "/") login.searchParams.set("next", pathname + search)
  return NextResponse.redirect(login)
}

export const config = {
  // 排除构建产物与 public 下的静态资源，其余页面和接口全部经过鉴权
  matcher: ["/((?!_next/static|_next/image|favicon.ico|ai-logos/|provider-logos/|.*\\.svg$).*)"],
}
