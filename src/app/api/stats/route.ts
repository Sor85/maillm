import { handle, json } from "@/lib/api"
import { dashboardStats } from "@/lib/queries"

export const GET = handle(async () => json(await dashboardStats()))
