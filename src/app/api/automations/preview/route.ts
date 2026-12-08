import { z } from "zod"
import { handle, json } from "@/lib/api"
import { previewRule } from "@/lib/automation/engine"
import { conditionsInput } from "@/lib/automation/validators"

const body = z.object({ conditions: conditionsInput, aiCondition: z.string().trim().max(500).default("") })

/** 用最近的邮件试跑规则，只返回命中情况，不投递。 */
export const POST = handle(async (req: Request) => json(await previewRule(body.parse(await req.json()))))
