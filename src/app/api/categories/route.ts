import { handle, json } from "@/lib/api"
import { categoryInput, createCategory, getCategories } from "@/lib/category-store"

export const GET = handle(async () => json(await getCategories()))

export const POST = handle(async (req: Request) => json(await createCategory(categoryInput.parse(await req.json()))))
