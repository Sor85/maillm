import fs from "node:fs/promises"
import path from "node:path"

const DIR = path.resolve(process.env.MAILLM_DATA_DIR ?? "data", "favicons")
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

// 品牌图标经服务端获取并落盘缓存：浏览器不直接请求外部域名，未命中也缓存空结果避免重复请求
export async function GET(_req: Request, ctx: RouteContext<"/api/favicon/[domain]">) {
  const domain = (await ctx.params).domain.toLowerCase()
  if (!DOMAIN.test(domain)) return new Response(null, { status: 404 })
  const file = path.join(DIR, `${domain}.ico`)
  const miss = path.join(DIR, `${domain}.miss`)
  const headers = { "Cache-Control": "public, max-age=604800" }
  try {
    const buf = await fs.readFile(file)
    return new Response(new Uint8Array(buf), { headers: { ...headers, "Content-Type": "image/x-icon" } })
  } catch {}
  try {
    const stat = await fs.stat(miss)
    if (Date.now() - stat.mtimeMs < 7 * 86_400_000) return new Response(null, { status: 404 })
  } catch {}
  await fs.mkdir(DIR, { recursive: true })
  try {
    const res = await fetch(`https://icons.duckduckgo.com/ip3/${domain}.ico`, { signal: AbortSignal.timeout(5000) })
    const buf = Buffer.from(await res.arrayBuffer())
    // DuckDuckGo 对未知域名返回一个通用占位图（约 1KB 以下的特定图标），按状态码与大小过滤
    if (!res.ok || buf.length < 200) throw new Error("miss")
    await fs.writeFile(file, buf)
    return new Response(new Uint8Array(buf), {
      headers: { ...headers, "Content-Type": res.headers.get("content-type") ?? "image/x-icon" },
    })
  } catch {
    await fs.writeFile(miss, "")
    return new Response(null, { status: 404 })
  }
}
