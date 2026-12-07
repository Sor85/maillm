import "server-only"

import { connection } from "next/server"
import { z } from "zod"
import { AINotConfiguredError } from "@/lib/ai/model"
import { errorText } from "@/lib/mail/client"

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, init)
}

export function fail(e: unknown, status = 500) {
  if (e instanceof z.ZodError) return Response.json({ error: "参数不合法", issues: e.issues }, { status: 400 })
  if (e instanceof AINotConfiguredError) return Response.json({ error: e.message, code: "AI_NOT_CONFIGURED" }, { status: 412 })
  return Response.json({ error: errorText(e) }, { status })
}

/**
 * 统一包装 Route Handler：异常转为 { error } JSON 响应。
 * 开启 Cache Components 后不读请求数据的 GET 会在构建时预渲染，这里统一声明为请求时执行，所有接口都返回实时数据。
 */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      await connection()
      return await fn(...args)
    } catch (e) {
      return fail(e)
    }
  }
}

export function idOf(raw: string) {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) throw new z.ZodError([{ code: "custom", message: "id 不合法", path: ["id"], input: raw }])
  return id
}
