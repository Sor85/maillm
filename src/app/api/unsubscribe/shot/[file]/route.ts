import fs from "node:fs/promises"
import path from "node:path"
import { SHOT_DIR } from "@/lib/unsubscribe/agent"

export async function GET(_req: Request, ctx: RouteContext<"/api/unsubscribe/shot/[file]">) {
  const { file } = await ctx.params
  if (!/^job-\d+-\d+\.png$/.test(file)) return new Response("Not found", { status: 404 })
  try {
    const buf = await fs.readFile(path.join(SHOT_DIR, file))
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400, immutable" },
    })
  } catch {
    return new Response("Not found", { status: 404 })
  }
}
