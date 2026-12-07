import { generateText } from "ai"
import { handle, json } from "@/lib/api"
import { getModel } from "@/lib/ai/model"

export const POST = handle(async () => {
  const started = Date.now()
  const { model } = await getModel()
  const { text } = await generateText({ model, prompt: "回复「OK」两个字母即可。" })
  return json({ ok: true, text: text.slice(0, 50), ms: Date.now() - started })
})
