"use client"

import * as React from "react"
import pkg from "../../../package.json"
import { Logo } from "@/components/shell/logo"

const deps = pkg.dependencies as Record<string, string>
const ver = (name: string) => deps[name]?.replace(/^[\^~]/, "")

// 关于页列出的核心依赖，版本号直接读取 package.json，升级后自动同步
const STACK: { name: string; pkg: string; role: string }[] = [
  { name: "Next.js", pkg: "next", role: "应用框架" },
  { name: "React", pkg: "react", role: "界面" },
  { name: "Vercel AI SDK", pkg: "ai", role: "模型接入" },
  { name: "Drizzle ORM", pkg: "drizzle-orm", role: "数据访问" },
  { name: "libSQL", pkg: "@libsql/client", role: "本地 SQLite" },
  { name: "ImapFlow", pkg: "imapflow", role: "IMAP 收信" },
  { name: "Nodemailer", pkg: "nodemailer", role: "SMTP 发信" },
  { name: "Playwright", pkg: "playwright", role: "退订浏览器" },
  { name: "Motion", pkg: "motion", role: "动画" },
]

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b py-6 last:border-0 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="text-[13.5px] font-semibold">{title}</h3>
        {description && <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-4 text-[13px] leading-6">
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  )
}

/** 关于：应用标识、版本、数据存储位置、开源协议与核心依赖。 */
export function AboutSettings() {
  return (
    <div>
      <div className="flex items-center gap-4 border-b py-6">
        <Logo size={52} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] leading-7 font-semibold tracking-tight">MailLM</h2>
            <span className="rounded-md bg-muted px-1.5 font-mono text-[11.5px] leading-5 text-muted-foreground ring-1 ring-border">v{pkg.version}</span>
          </div>
          <p className="text-[12.5px] leading-5 text-muted-foreground">聚合多个邮箱的 AI 收件箱</p>
        </div>
      </div>

      <Section title="项目">
        <Row label="版本">{pkg.version}</Row>
        <Row label="邮件协议">IMAP 收取，SMTP 发送；已读与标记状态回写到邮件服务器</Row>
        <Row label="数据存储">
          本地 SQLite，默认位于 <code className="rounded bg-muted px-1 font-mono text-[12px]">data/maillm.db</code>，可通过环境变量{" "}
          <code className="rounded bg-muted px-1 font-mono text-[12px]">DATABASE_URL</code> 指定
        </Row>
        <Row label="开源协议">MIT License · © 2026 sor85</Row>
      </Section>

      <Section title="技术栈" description="版本号取自当前安装的依赖声明。">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {STACK.map((s) => (
            <li key={s.pkg} className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2 ring-1 ring-border/60">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{s.name}</span>
                <span className="block truncate text-[11.5px] text-muted-foreground">{s.role}</span>
              </span>
              <span className="shrink-0 rounded-md bg-card px-1.5 font-mono text-[11px] text-muted-foreground ring-1 ring-border">{ver(s.pkg) ?? "—"}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
