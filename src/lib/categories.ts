import type { SenderType } from "@/lib/db/schema"

/**
 * AI 分类定义，用户可在「设置 → 分类」增删改，存储在 settings 表的 categories 键。
 * description 会原样写进分析提示词，是模型判定分类的依据。
 * color 是色槽编号（色板见 globals.css 的 --series-*），0 为中性灰；分类与色槽固定绑定，筛选时颜色不随排名变化。
 */
export interface Category {
  id: string
  label: string
  color: number
  description: string
}

/** 兜底分类：不可删除，删除其他分类时邮件可归入此处。 */
export const FALLBACK_CATEGORY = "other"

export const COLOR_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 0] as const

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "personal", label: "个人", color: 1, description: "亲友、个人往来" },
  { id: "work", label: "工作", color: 7, description: "同事、客户、合作方直接写来的工作邮件" },
  { id: "finance", label: "财务", color: 4, description: "账单、银行、支付、订单、发票" },
  { id: "notification", label: "通知", color: 3, description: "平台与系统自动发送的通知：代码托管与协作工具动态、验证码、安全提醒、物流" },
  { id: "social", label: "社交", color: 5, description: "社交平台动态" },
  { id: "newsletter", label: "订阅", color: 6, description: "用户主动订阅的资讯、周刊、博客更新" },
  { id: "promotion", label: "推广", color: 2, description: "广告、营销、优惠" },
  { id: FALLBACK_CATEGORY, label: "其他", color: 0, description: "不属于以上任何分类" },
]

export function slotColor(slot: number) {
  return slot ? `var(--series-${slot})` : "var(--series-other)"
}

/** 按 id 查找分类；已删除或未知的 id 回落到兜底分类，兜底分类也缺失时返回中性占位。 */
export function findCategory(list: Category[], id?: string | null): Category {
  return (
    list.find((c) => c.id === id) ??
    list.find((c) => c.id === FALLBACK_CATEGORY) ?? { id: FALLBACK_CATEGORY, label: "其他", color: 0, description: "" }
  )
}

export const SENDER_TYPES: Record<SenderType, string> = {
  person: "个人",
  company: "企业",
  service: "服务",
  newsletter: "订阅号",
  bank: "金融机构",
  government: "政府机构",
  unknown: "未知",
}

export const SENDER_TYPE_IDS = Object.keys(SENDER_TYPES) as [SenderType, ...SenderType[]]
