import { z } from "zod"
import { handle, json } from "@/lib/api"
import { channels, db, ready } from "@/lib/db"
import { channelDef } from "@/lib/automation/channel-types"
import { listChannels, mergeConfig, publicChannel, SUPPORTED_TYPES, writeConfig } from "@/lib/automation/channels"
import { syncBots } from "@/lib/automation/runtime"
import { channelInput } from "@/lib/automation/validators"

export const GET = handle(async () => json((await listChannels()).map(publicChannel)))

export const POST = handle(async (req: Request) => {
  await ready()
  const body = channelInput.extend({ type: z.enum(SUPPORTED_TYPES) }).parse(await req.json())
  const config = mergeConfig(body.type, {}, body.config)
  const [row] = await db
    .insert(channels)
    .values({
      name: body.name,
      type: body.type,
      config: writeConfig(config),
      enabled: body.enabled ?? true,
      interactive: !!channelDef(body.type)?.interactive && !!body.interactive,
    })
    .returning()
  await syncBots()
  return json(publicChannel(row))
})
