import { handle, json } from "@/lib/api"
import { reanalyzeAll } from "@/lib/category-store"

export const POST = handle(async () => json(await reanalyzeAll()))
