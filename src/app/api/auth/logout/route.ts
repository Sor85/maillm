import { NextResponse } from "next/server"
import { handle } from "@/lib/api"
import { withoutSession } from "@/lib/session-cookie"

export const POST = handle(async () => withoutSession(NextResponse.json({ ok: true })))
