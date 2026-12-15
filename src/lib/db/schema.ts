import { sql } from "drizzle-orm"
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  provider: text("provider").notNull().default("custom"),
  imapHost: text("imap_host").notNull(),
  imapPort: integer("imap_port").notNull().default(993),
  imapSecure: integer("imap_secure", { mode: "boolean" }).notNull().default(true),
  smtpHost: text("smtp_host").notNull(),
  smtpPort: integer("smtp_port").notNull().default(465),
  smtpSecure: integer("smtp_secure", { mode: "boolean" }).notNull().default(true),
  username: text("username").notNull(),
  // AES-256-GCM 密文，见 src/lib/crypto.ts
  password: text("password").notNull(),
  color: integer("color").notNull().default(0),
  uidValidity: text("uid_validity"),
  lastUid: integer("last_uid").notNull().default(0),
  lastSyncAt: integer("last_sync_at", { mode: "timestamp_ms" }),
  lastError: text("last_error"),
  /** 自动同步间隔（分钟），0 关闭；null 使用环境变量默认值 */
  syncInterval: integer("sync_interval"),
  /** 同步收件箱最近的邮件数；null 使用环境变量默认值 */
  syncLimit: integer("sync_limit"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

/** AI 分类 id，可选值由用户在设置中维护，见 src/lib/categories.ts */
export type MailCategory = string

export type SenderType =
  | "person"
  | "company"
  | "service"
  | "newsletter"
  | "bank"
  | "government"
  | "unknown"

export interface UnsubscribeInfo {
  http: string[]
  mailto: string[]
  oneClick: boolean
  bodyLinks: string[]
}

export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    uid: integer("uid").notNull(),
    mailbox: text("mailbox").notNull().default("INBOX"),
    messageId: text("message_id"),
    inReplyTo: text("in_reply_to"),
    references: text("references"),
    fromName: text("from_name"),
    fromAddress: text("from_address").notNull().default(""),
    toText: text("to_text"),
    ccText: text("cc_text"),
    replyTo: text("reply_to"),
    subject: text("subject").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    text: text("text"),
    html: text("html"),
    date: integer("date", { mode: "timestamp_ms" }).notNull(),
    seen: integer("seen", { mode: "boolean" }).notNull().default(false),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    hasAttachments: integer("has_attachments", { mode: "boolean" })
      .notNull()
      .default(false),
    unsubscribe: text("unsubscribe", { mode: "json" }).$type<UnsubscribeInfo>(),
    /** IMAP \Answered 标记，用于把回复过的发件人视为往来联系人 */
    answered: integer("answered", { mode: "boolean" }).notNull().default(false),
    /** 收件服务器的发件域名认证结论；null 表示尚未读取 Authentication-Results */
    senderAuth: text("sender_auth", { enum: ["pass", "fail", "none"] }),

    /**
     * AI 分析状态：pending 进入后台队列自动分析；idle 为首次同步与补拉的历史邮件，不自动分析，
     * 由用户在邮件详情或分析弹窗中手动触发。
     */
    aiStatus: text("ai_status", {
      enum: ["idle", "pending", "running", "done", "error"],
    })
      .notNull()
      .default("pending"),
    aiError: text("ai_error"),
    category: text("category").$type<MailCategory>(),
    sourceName: text("source_name"),
    sourceType: text("source_type").$type<SenderType>(),
    sourceDomain: text("source_domain"),
    summary: text("summary"),
    keyPoints: text("key_points", { mode: "json" }).$type<string[]>(),
    importance: integer("importance"),
    isAd: integer("is_ad", { mode: "boolean" }),
    analyzedAt: integer("analyzed_at", { mode: "timestamp_ms" }),
    /** AI 判断这封邮件需要用户关注（回复、确认、处理）；null 表示尚未判断（关注功能上线前分析的邮件） */
    attention: integer("attention", { mode: "boolean" }),
    /** 需要关注的原因，一句话，作为简报待办的正文 */
    attentionReason: text("attention_reason"),
    /** 关注事项已处理：回复后自动写入，或用户手动勾选；撤销时清空 */
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    /** 「稍后」推迟到的时间，到点后回到待处理 */
    snoozeUntil: integer("snooze_until", { mode: "timestamp_ms" }),
    /** AI 译文缓存（JSON：目标语言与原文分段的哈希 + 逐段译文），用户手动触发翻译后写入，避免重复消耗 token */
    translation: text("translation"),
    /** 译文对应的目标语言；与当前设置不一致时提示重新翻译 */
    translationLang: text("translation_lang"),
    /**
     * 自动化规则处理状态：增量同步新到的邮件为 pending，处理后为 done。
     * 首次同步与 UIDVALIDITY 变化后的全量拉取不写 pending（null），历史邮件不触发规则。
     */
    automationStatus: text("automation_status", { enum: ["pending", "done"] }),
  },
  (t) => [
    uniqueIndex("messages_account_uid").on(t.accountId, t.mailbox, t.uid),
    index("messages_date").on(t.date),
    index("messages_from").on(t.fromAddress),
    index("messages_ai_status").on(t.aiStatus),
    index("messages_automation_status").on(t.automationStatus),
    index("messages_attention").on(t.attention),
  ]
)

export type UnsubscribeMethod = "one-click" | "mailto" | "browser"

export interface UnsubscribeStep {
  at: number
  kind: "info" | "action" | "success" | "error" | "thought"
  text: string
  method?: UnsubscribeMethod
  screenshot?: string
}

export const unsubscribeJobs = sqliteTable(
  "unsubscribe_jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    senderAddress: text("sender_address").notNull(),
    senderName: text("sender_name"),
    messageId: integer("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    accountId: integer("account_id").references(() => accounts.id, {
      onDelete: "cascade",
    }),
    status: text("status", {
      enum: ["queued", "running", "success", "failed", "manual"],
    })
      .notNull()
      .default("queued"),
    method: text("method").$type<UnsubscribeMethod>(),
    steps: text("steps", { mode: "json" })
      .$type<UnsubscribeStep[]>()
      .notNull()
      .default(sql`'[]'`),
    error: text("error"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("unsub_sender").on(t.senderAddress)]
)

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

/** 外部平台通道：推送目标、AI 平台或双向 bot，类型与配置字段见 src/lib/automation/channels.ts */
export const channels = sqliteTable("channels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  // AES-256-GCM 加密的配置 JSON，含 token、签名密钥等
  config: text("config").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  /** 是否接收该平台发来的消息，作为 bot 交互；仅部分类型支持 */
  interactive: integer("interactive", { mode: "boolean" }).notNull().default(false),
  lastError: text("last_error"),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

/** 规则条件，列表内为「任一」、不同字段之间为「同时满足」，空值表示不限，见 src/lib/automation/rules.ts */
export interface AutomationConditions {
  accountIds: number[]
  senders: string[]
  keywords: string[]
  keywordScope: "subject" | "all"
  excludeKeywords: string[]
  categories: string[]
  minImportance: number | null
  isAd: boolean | null
  senderTypes: SenderType[]
  requireAuth: boolean
}

export const automations = sqliteTable("automations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  conditions: text("conditions", { mode: "json" }).$type<AutomationConditions>().notNull(),
  /** 交给 AI 判断的条件描述；空字符串表示不使用 AI 判断 */
  aiCondition: text("ai_condition").notNull().default(""),
  channelIds: text("channel_ids", { mode: "json" }).$type<number[]>().notNull(),
  /** 自定义消息模板，空字符串使用通道默认格式 */
  template: text("template").notNull().default(""),
  hits: integer("hits").notNull().default(0),
  lastHitAt: integer("last_hit_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export const automationRuns = sqliteTable(
  "automation_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    automationId: integer("automation_id").references(() => automations.id, { onDelete: "cascade" }),
    channelId: integer("channel_id").references(() => channels.id, { onDelete: "set null" }),
    messageId: integer("message_id").references(() => messages.id, { onDelete: "cascade" }),
    /** test 为通道测试，不关联规则与邮件 */
    kind: text("kind", { enum: ["rule", "test"] }).notNull().default("rule"),
    status: text("status", { enum: ["success", "failed"] }).notNull(),
    detail: text("detail"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    // 同一规则对同一邮件、同一通道只投递一次
    uniqueIndex("automation_runs_once").on(t.automationId, t.messageId, t.channelId),
    index("automation_runs_created").on(t.createdAt),
  ]
)

export type Account = typeof accounts.$inferSelect
export type Message = typeof messages.$inferSelect
export type UnsubscribeJob = typeof unsubscribeJobs.$inferSelect
export type Channel = typeof channels.$inferSelect
export type Automation = typeof automations.$inferSelect
export type AutomationRun = typeof automationRuns.$inferSelect
