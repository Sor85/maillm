export interface MailPreset {
  id: string
  label: string
  domains: string[]
  imap: { host: string; port: number; secure: boolean }
  smtp: { host: string; port: number; secure: boolean }
  hint?: string
  brand: string
}

// 服务商原版 logo，存放在 public/provider-logos；网易 163 与 126 共用同一标志
export const PROVIDER_LOGOS: Record<string, { src: string; full?: boolean }> = {
  gmail: { src: "/provider-logos/gmail.svg" },
  outlook: { src: "/provider-logos/outlook.svg" },
  qq: { src: "/provider-logos/qq.png" },
  "163": { src: "/provider-logos/netease.png" },
  "126": { src: "/provider-logos/netease.png" },
  icloud: { src: "/provider-logos/icloud.png" },
  // Yahoo 标志本身是紫色方块，铺满图标块
  yahoo: { src: "/provider-logos/yahoo.png", full: true },
  aliyun: { src: "/provider-logos/aliyun.png" },
}

export const MAIL_PRESETS: MailPreset[] = [
  {
    id: "gmail",
    label: "Gmail",
    domains: ["gmail.com", "googlemail.com"],
    imap: { host: "imap.gmail.com", port: 993, secure: true },
    smtp: { host: "smtp.gmail.com", port: 465, secure: true },
    hint: "需开启两步验证并使用「应用专用密码」",
    brand: "#ea4335",
  },
  {
    id: "outlook",
    label: "Outlook",
    domains: ["outlook.com", "hotmail.com", "live.com", "msn.com"],
    imap: { host: "outlook.office365.com", port: 993, secure: true },
    smtp: { host: "smtp.office365.com", port: 587, secure: false },
    hint: "个人账户需在安全设置中允许 IMAP 并使用应用密码",
    brand: "#0a64d6",
  },
  {
    id: "qq",
    label: "QQ 邮箱",
    domains: ["qq.com", "foxmail.com", "vip.qq.com"],
    imap: { host: "imap.qq.com", port: 993, secure: true },
    smtp: { host: "smtp.qq.com", port: 465, secure: true },
    hint: "在 设置 → 账户 中开启 IMAP/SMTP 服务并生成授权码",
    brand: "#1aad19",
  },
  {
    id: "163",
    label: "网易 163",
    domains: ["163.com"],
    imap: { host: "imap.163.com", port: 993, secure: true },
    smtp: { host: "smtp.163.com", port: 465, secure: true },
    hint: "在 设置 → POP3/SMTP/IMAP 中开启服务并使用授权码",
    brand: "#d81e06",
  },
  {
    id: "126",
    label: "网易 126",
    domains: ["126.com"],
    imap: { host: "imap.126.com", port: 993, secure: true },
    smtp: { host: "smtp.126.com", port: 465, secure: true },
    hint: "在 设置 → POP3/SMTP/IMAP 中开启服务并使用授权码",
    brand: "#2b8a3e",
  },
  {
    id: "icloud",
    label: "iCloud",
    domains: ["icloud.com", "me.com", "mac.com"],
    imap: { host: "imap.mail.me.com", port: 993, secure: true },
    smtp: { host: "smtp.mail.me.com", port: 587, secure: false },
    hint: "用户名为邮箱前缀，密码使用 Apple ID 的 App 专用密码",
    brand: "#3d8bfd",
  },
  {
    id: "yahoo",
    label: "Yahoo",
    domains: ["yahoo.com", "ymail.com"],
    imap: { host: "imap.mail.yahoo.com", port: 993, secure: true },
    smtp: { host: "smtp.mail.yahoo.com", port: 465, secure: true },
    hint: "需生成应用密码",
    brand: "#6001d2",
  },
  {
    id: "aliyun",
    label: "阿里邮箱",
    domains: ["aliyun.com"],
    imap: { host: "imap.aliyun.com", port: 993, secure: true },
    smtp: { host: "smtp.aliyun.com", port: 465, secure: true },
    brand: "#ff6a00",
  },
]

export const CUSTOM_PRESET: MailPreset = {
  id: "custom",
  label: "其他 IMAP",
  domains: [],
  imap: { host: "", port: 993, secure: true },
  smtp: { host: "", port: 465, secure: true },
  brand: "#71717a",
}

export function presetFor(email: string): MailPreset {
  const domain = email.split("@")[1]?.toLowerCase() ?? ""
  return MAIL_PRESETS.find((p) => p.domains.includes(domain)) ?? CUSTOM_PRESET
}

export function presetById(id: string): MailPreset {
  return MAIL_PRESETS.find((p) => p.id === id) ?? CUSTOM_PRESET
}
