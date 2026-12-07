export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: unknown
  ) {
    super(message)
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text()
  // 会话过期：整页跳转登录页并带回当前地址；鉴权接口自身的 401（如密码错误）照常抛出
  if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth")) {
    const next = window.location.pathname + window.location.search
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 整页跳转以清空已缓存的数据
    window.location.assign(`/login${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`)
  }
  if (!res.ok) throw new ApiError((data as { error?: string })?.error ?? `请求失败（${res.status}）`, res.status, data)
  return data as T
}

export const fetcher = <T,>(url: string) => api<T>(url)
