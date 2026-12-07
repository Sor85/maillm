import { handle, json } from "@/lib/api"
import { listJobs } from "@/lib/unsubscribe/runner"

export const GET = handle(async () => json(await listJobs()))
