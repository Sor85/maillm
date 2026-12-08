import { desc, eq } from "drizzle-orm"
import { handle, json } from "@/lib/api"
import { automationRuns, automations, channels, db, messages, ready } from "@/lib/db"

export const GET = handle(async () => {
  await ready()
  const rows = await db
    .select({
      id: automationRuns.id,
      kind: automationRuns.kind,
      status: automationRuns.status,
      detail: automationRuns.detail,
      createdAt: automationRuns.createdAt,
      messageId: automationRuns.messageId,
      rule: automations.name,
      channel: channels.name,
      channelType: channels.type,
      subject: messages.subject,
    })
    .from(automationRuns)
    .leftJoin(automations, eq(automations.id, automationRuns.automationId))
    .leftJoin(channels, eq(channels.id, automationRuns.channelId))
    .leftJoin(messages, eq(messages.id, automationRuns.messageId))
    .orderBy(desc(automationRuns.createdAt), desc(automationRuns.id))
    .limit(50)
  return json(rows)
})
