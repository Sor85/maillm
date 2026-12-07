import "server-only"

import { generateText, Output, type LanguageModel } from "ai"
import { z } from "zod"

function extractJson(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = fenced ? fenced[1] : text
  const start = body.search(/[{[]/)
  const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"))
  if (start < 0 || end < start) throw new Error("模型没有返回 JSON")
  return JSON.parse(body.slice(start, end + 1))
}

/**
 * 先用 Output.object 走原生结构化输出；部分 OpenAI 兼容网关不支持 json_schema，
 * 失败时退回「提示词约束 + 本地 zod 校验」。
 */
export async function generateStructured<S extends z.ZodType>(opts: {
  model: LanguageModel
  schema: S
  instructions: string
  prompt: string
  abortSignal?: AbortSignal
}): Promise<z.infer<S>> {
  try {
    const { output } = await generateText({
      model: opts.model,
      instructions: opts.instructions,
      prompt: opts.prompt,
      output: Output.object({ schema: opts.schema }),
      abortSignal: opts.abortSignal,
    })
    return output as z.infer<S>
  } catch (e) {
    if (opts.abortSignal?.aborted) throw e
    const shape = JSON.stringify(z.toJSONSchema(opts.schema))
    const { text } = await generateText({
      model: opts.model,
      instructions: `${opts.instructions}\n\n只输出一个符合以下 JSON Schema 的 JSON 对象，不要输出任何其他文字：\n${shape}`,
      prompt: opts.prompt,
      abortSignal: opts.abortSignal,
    })
    return opts.schema.parse(extractJson(text))
  }
}
