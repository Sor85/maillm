import { z } from "zod"
import { SENDER_TYPE_IDS } from "@/lib/categories"

const tags = z.array(z.string().trim().min(1).max(200)).max(50).default([])

export const conditionsInput = z.object({
  accountIds: z.array(z.number().int()).default([]),
  senders: tags,
  keywords: tags,
  keywordScope: z.enum(["subject", "all"]).default("all"),
  excludeKeywords: tags,
  categories: z.array(z.string()).default([]),
  minImportance: z.number().int().min(1).max(5).nullable().default(null),
  isAd: z.boolean().nullable().default(null),
  senderTypes: z.array(z.enum(SENDER_TYPE_IDS)).default([]),
  requireAuth: z.boolean().default(false),
})

export const automationInput = z.object({
  name: z.string().trim().min(1).max(40),
  enabled: z.boolean().default(true),
  conditions: conditionsInput,
  aiCondition: z.string().trim().max(500).default(""),
  channelIds: z.array(z.number().int()).min(1, "至少选择一个通道"),
  template: z.string().max(4000).default(""),
})

export const channelInput = z.object({
  name: z.string().trim().min(1).max(40),
  enabled: z.boolean().optional(),
  interactive: z.boolean().optional(),
  config: z.record(z.string(), z.string().nullable().optional()).default({}),
})
