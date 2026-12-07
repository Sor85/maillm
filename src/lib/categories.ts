import type { MailCategory, SenderType } from "@/lib/db/schema"

// 分类与分类色槽一一固定（色板见 globals.css 的 --series-*），筛选时颜色不随排名变化。
export const CATEGORIES: {
  id: MailCategory
  label: string
  slot: number
  description: string
}[] = [
  { id: "personal", label: "个人", slot: 1, description: "亲友、个人往来" },
  { id: "work", label: "工作", slot: 7, description: "同事、客户、项目协作" },
  { id: "finance", label: "财务", slot: 4, description: "账单、银行、发票、订单" },
  { id: "notification", label: "通知", slot: 3, description: "系统通知、验证码、提醒" },
  { id: "social", label: "社交", slot: 5, description: "社交平台动态" },
  { id: "newsletter", label: "订阅", slot: 6, description: "资讯、周刊、博客更新" },
  { id: "promotion", label: "推广", slot: 2, description: "广告、营销、优惠" },
  { id: "other", label: "其他", slot: 0, description: "未归类" },
]

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<
  MailCategory,
  (typeof CATEGORIES)[number]
>

export function categoryColor(id?: string | null) {
  const slot = CATEGORY_MAP[id as MailCategory]?.slot ?? 0
  return slot ? `var(--series-${slot})` : "var(--series-other)"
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

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [MailCategory, ...MailCategory[]]
export const SENDER_TYPE_IDS = Object.keys(SENDER_TYPES) as [SenderType, ...SenderType[]]
