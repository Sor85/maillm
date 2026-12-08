"use client"

import * as React from "react"
import useSWR, { type SWRConfiguration } from "swr"
import useSWRInfinite from "swr/infinite"
import type { Digest, DigestState } from "@/lib/ai/digest"
import type { AnalysisOverview } from "@/lib/ai/queue"
import { DEFAULT_CATEGORIES, findCategory, slotColor, type Category } from "@/lib/categories"
import type { Automation, Message, UnsubscribeJob, UnsubscribeMethod } from "@/lib/db/schema"
import type { AccountSummary, DashboardStats, MessageListItem, Subscription } from "@/lib/queries"
import { fetcher } from "@/lib/fetcher"
import type { RemoteImageMode, TrustReason } from "@/lib/mail/trust"

/** JSON 传输后 Date 变为字符串。 */
export type Serialized<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K]
}

export function useAccounts(config?: SWRConfiguration) {
  return useSWR<Serialized<AccountSummary>[]>("/api/accounts", fetcher, { refreshInterval: 15_000, ...config })
}

export function useStats() {
  return useSWR<DashboardStats>("/api/stats", fetcher, { refreshInterval: 10_000 })
}

export function useSubscriptions() {
  return useSWR<Subscription[]>("/api/subscriptions", fetcher, {
    // 有进行中的退订任务时加快轮询
    refreshInterval: (data) => (data?.some((s) => s.job && (s.job.status === "queued" || s.job.status === "running")) ? 1500 : 30_000),
  })
}

/** 分析详情：弹窗打开时才请求，队列运行中加快轮询。 */
export function useAnalysis(enabled: boolean) {
  return useSWR<AnalysisOverview>(enabled ? "/api/analysis" : null, fetcher, {
    refreshInterval: (d) => (d?.queue.running ? 1500 : 10_000),
  })
}

/** 简报：服务端按需自动生成，生成期间加快轮询。 */
export function useDigest() {
  return useSWR<DigestState>("/api/digest", fetcher, {
    refreshInterval: (d) => (d?.generating ? 2000 : 0),
  })
}

export interface MessageFilter {
  accountId?: number
  category?: string
  unread?: boolean
  flagged?: boolean
  important?: boolean
  q?: string
  sender?: string
}

export type ListItem = Serialized<MessageListItem>

export interface MessagePage {
  items: ListItem[]
  nextCursor: string | null
  counts: { category: string; total: number; unread: number }[] | null
}

function filterQuery(f: MessageFilter) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== "" && v !== false) p.set(k, String(v))
  return p
}

export function useMessages(filter: MessageFilter) {
  return useSWRInfinite<MessagePage>(
    (index, prev: MessagePage | null) => {
      if (prev && !prev.nextCursor) return null
      const p = filterQuery(filter)
      if (prev?.nextCursor) p.set("cursor", prev.nextCursor)
      return `/api/messages?${p}`
    },
    fetcher,
    { refreshInterval: 20_000, revalidateFirstPage: true }
  )
}

export type JobView = Serialized<UnsubscribeJob>

export type MessageDetail = Serialized<Message> & {
  account?: { id: number; name: string; email: string; color: number }
  senderCount: number
  unsubscribeMethods: UnsubscribeMethod[]
  unsubscribeJob: JobView | null
  remoteImages: { mode: RemoteImageMode; trust: TrustReason | null; autoLoad: boolean }
}

export function useMessage(id: number | null) {
  return useSWR<MessageDetail>(id ? `/api/messages/${id}` : null, fetcher, {
    refreshInterval: (d) => (d && (d.aiStatus === "pending" || d.aiStatus === "running") ? 2500 : 0),
  })
}

export function useJob(id: number | null) {
  return useSWR<JobView>(id ? `/api/unsubscribe/${id}` : null, fetcher, {
    refreshInterval: (d) => (!d || d.status === "queued" || d.status === "running" ? 1200 : 0),
  })
}

export interface AIPublicSettings {
  provider: "openai" | "anthropic" | "google" | "openai-compatible"
  baseURL: string
  model: string
  agentModel: string
  autoAnalyze: boolean
  agentVision: boolean
  language: string
  hasApiKey: boolean
  apiKeySource: "stored" | "env" | "none"
  configured: boolean
}

export function useAISettings() {
  return useSWR<AIPublicSettings>("/api/settings/ai", fetcher)
}

export interface MailSettings {
  remoteImages: RemoteImageMode
  trustedSenders: string[]
}

export function useMailSettings() {
  return useSWR<MailSettings>("/api/settings/mail", fetcher)
}

/**
 * 用户维护的 AI 分类。加载完成前用默认分类占位，保证首屏颜色和名称可用。
 * find 对已删除或未知的 id 回落到「其他」；color 返回 CSS 颜色值。
 */
export function useCategories() {
  const swr = useSWR<Category[]>("/api/categories", fetcher, { fallbackData: DEFAULT_CATEGORIES })
  const list = swr.data ?? DEFAULT_CATEGORIES
  const helpers = React.useMemo(
    () => ({
      find: (id?: string | null) => findCategory(list, id),
      color: (id?: string | null) => slotColor(findCategory(list, id).color),
    }),
    [list]
  )
  return { ...swr, list, ...helpers }
}

export interface ChannelView {
  id: number
  name: string
  type: string
  enabled: boolean
  interactive: boolean
  lastError: string | null
  lastUsedAt: string | null
  createdAt: string
  config: Record<string, string>
  secrets: Record<string, boolean>
}

export function useChannels() {
  return useSWR<ChannelView[]>("/api/channels", fetcher, { refreshInterval: 30_000 })
}

export type AutomationView = Serialized<Automation>

export function useAutomations() {
  return useSWR<AutomationView[]>("/api/automations", fetcher, { refreshInterval: 30_000 })
}

export interface AutomationRunView {
  id: number
  kind: "rule" | "test"
  status: "success" | "failed"
  detail: string | null
  createdAt: string
  messageId: number | null
  rule: string | null
  channel: string | null
  channelType: string | null
  subject: string | null
}

export function useAutomationRuns() {
  return useSWR<AutomationRunView[]>("/api/automations/runs", fetcher, { refreshInterval: 15_000 })
}

export function useAutomationSettings() {
  return useSWR<{ publicURL: string }>("/api/settings/automation", fetcher)
}

export type { AccountSummary, AnalysisOverview, DashboardStats, Digest, MessageListItem, Subscription }
