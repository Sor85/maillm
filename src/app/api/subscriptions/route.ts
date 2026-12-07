import { handle, json } from "@/lib/api"
import { subscriptions } from "@/lib/queries"

export const GET = handle(async () => json(await subscriptions()))
