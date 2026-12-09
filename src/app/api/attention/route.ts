import { handle, json } from "@/lib/api"
import { attentionQueue } from "@/lib/ai/attention"

export const GET = handle(async () => json(await attentionQueue()))
