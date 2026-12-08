/**
 * 通道类型定义，前后端共用：设置界面按 fields 渲染表单，服务端按同一份定义校验与脱敏。
 * secret 字段加密存储后不再返回前端，编辑时留空表示保持原值。
 */

export type ChannelType = "webhook" | "dify" | "coze" | "telegram" | "qqbot" | "onebot" | "wecom" | "dingtalk" | "feishu" | "bark" | "ntfy"

export type ChannelGroup = "push" | "ai" | "bot"

export interface ChannelField {
  key: string
  label: string
  kind?: "text" | "select" | "textarea"
  options?: { value: string; label: string }[]
  placeholder?: string
  hint?: string
  required?: boolean
  secret?: boolean
  /** 仅在另一字段取指定值时显示与校验 */
  when?: { key: string; value: string }
}

export interface ChannelTypeDef {
  type: ChannelType
  label: string
  group: ChannelGroup
  description: string
  fields: ChannelField[]
  /** 支持作为 bot 接收消息并交互 */
  interactive?: boolean
  defaults?: Record<string, string>
}

export const CHANNEL_GROUPS: Record<ChannelGroup, string> = {
  push: "消息推送",
  ai: "AI 平台与自动化",
  bot: "双向 bot",
}

export const CHANNEL_TYPES: ChannelTypeDef[] = [
  {
    type: "telegram",
    label: "Telegram",
    group: "bot",
    description: "通过 Telegram Bot 推送通知；开启交互后可直接在对话中查询、追问邮件并起草回复。",
    interactive: true,
    fields: [
      { key: "token", label: "Bot Token", secret: true, required: true, placeholder: "123456:ABC-DEF…", hint: "在 @BotFather 创建 bot 后获得" },
      { key: "chatId", label: "接收通知的 Chat ID", required: true, placeholder: "123456789 或 -100…", hint: "私聊填用户 ID，群组填群 ID；交互仅响应此 Chat ID 与下方允许的 ID" },
      { key: "allowedChats", label: "额外允许交互的 Chat ID", placeholder: "多个用英文逗号分隔，可留空" },
      { key: "apiBase", label: "API 地址", placeholder: "https://api.telegram.org", hint: "使用反向代理时填写" },
    ],
  },
  {
    type: "qqbot",
    label: "QQ 官方机器人",
    group: "bot",
    description: "通过 QQ 开放平台的官方机器人推送通知，以 WebSocket 接收消息，无需公网地址；开启交互后可在单聊或群聊 @ 机器人查询邮件。",
    interactive: true,
    defaults: { targetType: "user" },
    fields: [
      { key: "appId", label: "AppID", required: true, hint: "QQ 开放平台 q.qq.com 中机器人的「开发设置」" },
      { key: "appSecret", label: "AppSecret", secret: true, required: true },
      { key: "bindCode", label: "绑定口令", required: true, placeholder: "例如 mail-8f3k2", hint: "在 QQ 中向机器人发送「/bind 口令」，把该单聊或群设为通知目标，并允许发送者交互" },
      {
        key: "targetType",
        label: "通知目标类型",
        kind: "select",
        options: [
          { value: "user", label: "单聊" },
          { value: "group", label: "群聊" },
        ],
      },
      { key: "targetId", label: "通知目标 openid", placeholder: "绑定后自动填写", hint: "QQ 号与群号无法直接使用，平台只在收到消息时提供 openid" },
      { key: "allowedUsers", label: "允许交互的 openid", placeholder: "绑定后自动添加，多个用英文逗号分隔" },
    ],
  },
  {
    type: "onebot",
    label: "QQ（OneBot v11）",
    group: "bot",
    description: "经 NapCat、LLOneBot、Lagrange 等 OneBot v11 实现发送 QQ 消息，可 @ 群内的 AI bot 唤醒它处理；开启交互后可在 QQ 中查询邮件。",
    interactive: true,
    defaults: { targetType: "private" },
    fields: [
      { key: "baseURL", label: "OneBot HTTP 地址", required: true, placeholder: "http://192.168.1.10:3000", hint: "OneBot 实现的 HTTP 服务端地址" },
      { key: "accessToken", label: "Access Token", secret: true, placeholder: "未设置可留空" },
      {
        key: "targetType",
        label: "发送目标",
        kind: "select",
        options: [
          { value: "private", label: "私聊" },
          { value: "group", label: "群聊" },
        ],
      },
      { key: "targetId", label: "QQ 号或群号", required: true },
      { key: "mention", label: "@ 成员 QQ 号", placeholder: "唤醒群内 bot 时填写 bot 的 QQ 号", when: { key: "targetType", value: "group" } },
      { key: "allowedUsers", label: "允许交互的 QQ 号", placeholder: "多个用英文逗号分隔", hint: "交互模式只响应这些 QQ 号的消息；群聊中需要 @ 机器人" },
      { key: "secret", label: "上报签名密钥", secret: true, placeholder: "可留空", hint: "OneBot 上报配置中的 secret，用于校验来自 OneBot 的事件" },
    ],
  },
  {
    type: "webhook",
    label: "通用 Webhook",
    group: "ai",
    description: "向任意地址发送 HTTP 请求，可接入 n8n、Make、Zapier、自建服务或其他平台的 AI bot。",
    defaults: { method: "POST" },
    fields: [
      { key: "url", label: "请求地址", required: true, placeholder: "https://example.com/hook" },
      {
        key: "method",
        label: "请求方法",
        kind: "select",
        options: [
          { value: "POST", label: "POST" },
          { value: "PUT", label: "PUT" },
        ],
      },
      { key: "headers", label: "请求头", kind: "textarea", placeholder: "每行一个，例如\nAuthorization: Bearer xxx", secret: true },
      {
        key: "body",
        label: "请求体模板",
        kind: "textarea",
        placeholder: "留空发送完整事件 JSON；可用 {{subject}} 等变量，JSON 模板中变量自动转义",
      },
      { key: "secret", label: "签名密钥", secret: true, placeholder: "可留空", hint: "填写后附带 X-MailLM-Signature 头：sha256=HMAC-SHA256(请求体)" },
    ],
  },
  {
    type: "dify",
    label: "Dify",
    group: "ai",
    description: "调用 Dify 应用，把邮件事件交给 Dify 中编排的 Agent 或工作流处理。",
    defaults: { mode: "chat", baseURL: "https://api.dify.ai/v1" },
    fields: [
      { key: "baseURL", label: "API 地址", required: true, placeholder: "https://api.dify.ai/v1" },
      { key: "apiKey", label: "应用 API Key", secret: true, required: true, placeholder: "app-…" },
      {
        key: "mode",
        label: "应用类型",
        kind: "select",
        options: [
          { value: "chat", label: "聊天助手 / Agent" },
          { value: "workflow", label: "工作流" },
        ],
      },
      { key: "user", label: "用户标识", placeholder: "maillm" },
      { key: "inputKey", label: "工作流输入变量名", placeholder: "email", hint: "邮件内容填入该变量；其余事件字段按同名变量提供", when: { key: "mode", value: "workflow" } },
    ],
  },
  {
    type: "coze",
    label: "扣子 Coze",
    group: "ai",
    description: "调用扣子智能体，把邮件内容作为对话消息发给它处理。",
    defaults: { baseURL: "https://api.coze.cn" },
    fields: [
      {
        key: "baseURL",
        label: "API 地址",
        kind: "select",
        options: [
          { value: "https://api.coze.cn", label: "扣子（coze.cn）" },
          { value: "https://api.coze.com", label: "Coze（coze.com）" },
        ],
      },
      { key: "token", label: "访问令牌", secret: true, required: true, placeholder: "pat_…" },
      { key: "botId", label: "智能体 ID", required: true },
      { key: "user", label: "用户标识", placeholder: "maillm" },
    ],
  },
  {
    type: "wecom",
    label: "企业微信群机器人",
    group: "push",
    description: "向企业微信群机器人 Webhook 推送 Markdown 消息。",
    fields: [{ key: "url", label: "Webhook 地址", secret: true, required: true, placeholder: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…" }],
  },
  {
    type: "dingtalk",
    label: "钉钉群机器人",
    group: "push",
    description: "向钉钉自定义机器人推送 Markdown 消息，支持加签。",
    fields: [
      { key: "url", label: "Webhook 地址", secret: true, required: true, placeholder: "https://oapi.dingtalk.com/robot/send?access_token=…" },
      { key: "secret", label: "加签密钥", secret: true, placeholder: "SEC…，未开启加签可留空" },
    ],
  },
  {
    type: "feishu",
    label: "飞书群机器人",
    group: "push",
    description: "向飞书自定义机器人推送消息卡片，支持签名校验。",
    fields: [
      { key: "url", label: "Webhook 地址", secret: true, required: true, placeholder: "https://open.feishu.cn/open-apis/bot/v2/hook/…" },
      { key: "secret", label: "签名密钥", secret: true, placeholder: "未开启签名校验可留空" },
    ],
  },
  {
    type: "bark",
    label: "Bark",
    group: "push",
    description: "推送到 iOS 设备上的 Bark，重要邮件使用时效性通知。",
    defaults: { server: "https://api.day.app" },
    fields: [
      { key: "server", label: "服务器地址", required: true, placeholder: "https://api.day.app" },
      { key: "key", label: "设备 Key", secret: true, required: true },
    ],
  },
  {
    type: "ntfy",
    label: "ntfy",
    group: "push",
    description: "推送到 ntfy 主题，可用官方服务或自建服务器，按邮件重要程度设置优先级。",
    defaults: { server: "https://ntfy.sh" },
    fields: [
      { key: "server", label: "服务器地址", required: true, placeholder: "https://ntfy.sh" },
      { key: "topic", label: "主题", required: true },
      { key: "token", label: "访问令牌", secret: true, placeholder: "公开主题可留空" },
    ],
  },
]

export function channelDef(type: string) {
  return CHANNEL_TYPES.find((d) => d.type === type)
}

/** 字段当前是否生效（受 when 条件控制）。 */
export function fieldActive(f: ChannelField, values: Record<string, string>) {
  return !f.when || (values[f.when.key] ?? "") === f.when.value
}

/** 消息模板可用变量，规则模板与 Webhook 请求体模板共用。 */
export const TEMPLATE_VARS: { key: string; label: string }[] = [
  { key: "subject", label: "主题" },
  { key: "from", label: "发件人（名称 <地址>）" },
  { key: "fromName", label: "发件人名称" },
  { key: "fromAddress", label: "发件地址" },
  { key: "source", label: "AI 识别的来源" },
  { key: "account", label: "收件账户" },
  { key: "summary", label: "AI 摘要" },
  { key: "keyPoints", label: "关键信息点" },
  { key: "importance", label: "重要程度 1-5" },
  { key: "category", label: "分类名称" },
  { key: "date", label: "收件时间" },
  { key: "snippet", label: "正文开头" },
  { key: "body", label: "正文（截断至 3000 字）" },
  { key: "link", label: "邮件链接（需设置访问地址）" },
  { key: "rule", label: "规则名称" },
  { key: "reason", label: "AI 判断理由" },
]
