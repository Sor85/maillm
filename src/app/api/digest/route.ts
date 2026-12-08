import { z } from "zod"
import { handle, json } from "@/lib/api"
import { digestState, generateDigest } from "@/lib/ai/digest"

export const GET = handle(async () => json(await digestState()))

export const POST = handle(async (req: Request) => {
  const { hours } = z.object({ hours: z.number().int().min(6).max(168).default(48) }).parse(await req.json().catch(() => ({})))
  return json(await generateDigest(hours))
})
