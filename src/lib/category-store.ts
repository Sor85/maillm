import "server-only"

import { randomBytes } from "node:crypto"
import { eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { db, messages, ready } from "@/lib/db"
import { DEFAULT_CATEGORIES, FALLBACK_CATEGORY, type Category } from "@/lib/categories"
import { getSetting, setSetting } from "@/lib/settings"
import { enqueueAnalysis } from "@/lib/ai/queue"

export const categoryInput = z.object({
  label: z.string().trim().min(1, "名称不能为空").max(8, "名称最多 8 个字"),
  description: z.string().trim().min(1, "判定说明不能为空").max(200, "判定说明最多 200 字"),
  color: z.number().int().min(0).max(8),
})

/** 旧版默认判定说明 → 新版。只替换用户未改动过的原文，自定义说明保持不变。 */
const LEGACY_DESCRIPTIONS: Record<string, string> = {
  "同事、客户、项目协作": "同事、客户、合作方直接写来的工作邮件",
  "系统通知、验证码、安全提醒、物流": "平台与系统自动发送的通知：代码托管与协作工具动态、验证码、安全提醒、物流",
}

export async function getCategories(): Promise<Category[]> {
  const stored = await getSetting<Category[]>("categories")
  if (!stored?.length) return DEFAULT_CATEGORIES
  return stored.map((c) => (LEGACY_DESCRIPTIONS[c.description] ? { ...c, description: LEGACY_DESCRIPTIONS[c.description] } : c))
}

/** 保存时兜底分类始终存在且排在最后，作为未知 id 与删除分类后的归宿。 */
async function save(list: Category[]) {
  const rest = list.filter((c) => c.id !== FALLBACK_CATEGORY)
  const fallback = list.find((c) => c.id === FALLBACK_CATEGORY) ?? DEFAULT_CATEGORIES.find((c) => c.id === FALLBACK_CATEGORY)!
  const next = [...rest, fallback]
  await setSetting("categories", next)
  return next
}

function assertUniqueLabel(list: Category[], label: string, exceptId?: string) {
  if (list.some((c) => c.id !== exceptId && c.label === label)) throw new Error(`已存在名为「${label}」的分类`)
}

export async function createCategory(input: Omit<Category, "id">) {
  const list = await getCategories()
  assertUniqueLabel(list, input.label)
  const created: Category = { ...input, id: `c_${randomBytes(4).toString("hex")}` }
  return save([...list.filter((c) => c.id !== FALLBACK_CATEGORY), created, ...list.filter((c) => c.id === FALLBACK_CATEGORY)])
}

export async function updateCategory(id: string, patch: Partial<Omit<Category, "id">>) {
  const list = await getCategories()
  if (!list.some((c) => c.id === id)) throw new Error("分类不存在")
  if (patch.label) assertUniqueLabel(list, patch.label, id)
  return save(list.map((c) => (c.id === id ? { ...c, ...patch } : c)))
}

/**
 * 删除分类。原属该分类的邮件按 then 处理：
 * other 直接归入兜底分类；reanalyze 清空分类并标记为待分析，由后台队列按剩余分类重新判定，期间统计计入「其他」。
 */
export async function deleteCategory(id: string, then: "other" | "reanalyze") {
  if (id === FALLBACK_CATEGORY) throw new Error("「其他」是兜底分类，不能删除")
  const list = await getCategories()
  if (!list.some((c) => c.id === id)) throw new Error("分类不存在")
  const next = await save(list.filter((c) => c.id !== id))
  await ready()
  const moved = await db
    .update(messages)
    .set(then === "other" ? { category: FALLBACK_CATEGORY } : { category: null, aiStatus: "pending", aiError: null })
    .where(eq(messages.category, id))
    .returning({ id: messages.id })
  if (then === "reanalyze" && moved.length) enqueueAnalysis()
  return { categories: next, affected: moved.length }
}

/** 按当前分类定义重新分析全部已分析邮件。 */
export async function reanalyzeAll() {
  await ready()
  const rows = await db
    .update(messages)
    .set({ aiStatus: "pending", aiError: null })
    .where(inArray(messages.aiStatus, ["done", "error"]))
    .returning({ id: messages.id })
  enqueueAnalysis()
  return { affected: rows.length }
}
