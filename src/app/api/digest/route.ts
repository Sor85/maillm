import { z } from "zod"
import { handle, json } from "@/lib/api"
import { generateDigest, getCachedDigest } from "@/lib/ai/digest"

export const GET = handle(async () => json((await getCachedDigest()) ?? null))

export const POST = handle(async (req: Request) => {
  const { hours } = z.object({ hours: z.number().int().min(6).max(168).default(48) }).parse(await req.json().catch(() => ({})))
  return json(await generateDigest(hours))
})
