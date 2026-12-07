import { z } from "zod"
import { handle, json } from "@/lib/api"
import { categoryInput, deleteCategory, updateCategory } from "@/lib/category-store"

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/categories/[id]">) => {
  const { id } = await ctx.params
  return json(await updateCategory(id, categoryInput.partial().parse(await req.json())))
})

const remove = z.object({ then: z.enum(["other", "reanalyze"]) })

export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/categories/[id]">) => {
  const { id } = await ctx.params
  const { then } = remove.parse(Object.fromEntries(new URL(req.url).searchParams))
  return json(await deleteCategory(id, then))
})
