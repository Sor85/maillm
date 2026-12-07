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
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export type MailCategory =
  | "personal"
  | "work"
  | "finance"
  | "notification"
  | "social"
  | "newsletter"
  | "promotion"
  | "other"

export type SenderType =
  | "person"
  | "company"
  | "service"
  | "newsletter"
  | "bank"
  | "government"
  | "unknown"

export interface ActionItem {
  text: string
  due?: string | null
  done?: boolean
}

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

    aiStatus: text("ai_status", {
      enum: ["pending", "running", "done", "error"],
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
    actionItems: text("action_items", { mode: "json" }).$type<ActionItem[]>(),
    importance: integer("importance"),
    isAd: integer("is_ad", { mode: "boolean" }),
    analyzedAt: integer("analyzed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("messages_account_uid").on(t.accountId, t.mailbox, t.uid),
    index("messages_date").on(t.date),
    index("messages_from").on(t.fromAddress),
    index("messages_ai_status").on(t.aiStatus),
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

export type Account = typeof accounts.$inferSelect
export type Message = typeof messages.$inferSelect
export type UnsubscribeJob = typeof unsubscribeJobs.$inferSelect
