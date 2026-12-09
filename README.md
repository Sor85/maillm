# MailLM

聚合多个邮箱的 AI 收件箱。通过 IMAP/SMTP 接入 Gmail、Outlook、QQ、网易、iCloud 等邮箱，邮件存储在本地 SQLite，AI 能力基于 [Vercel AI SDK](https://ai-sdk.dev)。

## 界面预览

截图使用演示数据。

<table>
  <tr>
    <th width="50%">概览</th>
    <th width="50%">收件箱</th>
  </tr>
  <tr>
    <td><img src="docs/images/overview.webp" alt="概览：AI 收件箱简报与值得关注的邮件、未读/今日/重要/广告指标、近 14 天分邮箱收信趋势、AI 分类分布"></td>
    <td><img src="docs/images/inbox.webp" alt="收件箱：邮箱与 AI 分类筛选、带 AI 摘要的邮件列表，右侧邮件详情显示发件人、AI 摘要、要点与重要度"></td>
  </tr>
  <tr>
    <th>订阅管理</th>
    <th>设置 · 邮箱账户</th>
  </tr>
  <tr>
    <td><img src="docs/images/subscriptions.webp" alt="订阅管理：退订进度、每周订阅邮件量、退订方式统计，按发件方聚合的订阅卡片与一键退订"></td>
    <td><img src="docs/images/settings-accounts.webp" alt="设置窗口的邮箱账户页：Gmail、Outlook、QQ 邮箱卡片，显示邮件数、未读数、已读比例与同步状态"></td>
  </tr>
  <tr>
    <th>设置 · AI 服务</th>
    <th>设置 · 分类</th>
  </tr>
  <tr>
    <td><img src="docs/images/settings-ai.webp" alt="设置窗口的 AI 服务页：选择 OpenAI、Anthropic、Google 或兼容接口，填写 API Key，分别指定分析模型与退订 Agent 模型"></td>
    <td><img src="docs/images/settings-categories.webp" alt="设置窗口的分类页：各 AI 分类的颜色、邮件数与判定说明，可新增、编辑、删除，或按当前分类重新分析全部邮件"></td>
  </tr>
</table>

## 功能

| 模块 | 说明 |
| --- | --- |
| 概览 | 收件箱简报：AI 逐封判断需要处理的邮件组成待办队列，回复后自动完成，也可手动勾选或推迟到次日早上，附到达时间线；未读/重要/广告指标、14 天分邮箱收信趋势、AI 分类分布、高频来源 |
| 收件箱 | 多邮箱统一列表，按邮箱、AI 分类、未读/重要/标记筛选；每封邮件显示 AI 摘要、要点、重要度与来源识别 |
| AI 分类 | 分类可在设置中增删改，每个分类的判定说明写入分析提示词；删除时可选择邮件归入「其他」或立即重新分析，也可按当前分类重新分析全部邮件 |
| 来源识别 | AI 从发件地址与正文识别真实品牌/机构/个人、来源类型与官网域名，并显示品牌图标 |
| 一键退订 | 逐级尝试：RFC 8058 标准一键退订 → mailto 退订邮件 → AI 驱动的后台浏览器（Playwright）打开退订页并操作；全过程有步骤时间线与截图 |
| AI 回复 | 选择语气、填写要点，流式生成回复；可润色已有草稿，编辑后从对应邮箱发送并保持会话线索 |
| 自动化 | 按收件账户、发件人、关键词（支持正则）、分类、重要度、广告、来源类型等条件匹配新邮件，可追加一句话描述交给 AI 判断；命中后推送到 Telegram、QQ 官方机器人、QQ（OneBot v11）、企业微信、钉钉、飞书、Bark、ntfy，或通过通用 Webhook、Dify、扣子唤醒其他平台的 AI；规则可用最近邮件试运行，发送记录保留 30 天 |
| 外部 bot | Telegram（长轮询，无需公网）、QQ 官方机器人（WebSocket 网关，无需公网，向机器人发送 `/bind 口令` 绑定通知目标）与 QQ（OneBot HTTP 上报）通道开启交互后，可在对话中查询、追问邮件，回复通知消息即针对该邮件；AI 起草的回复需用户确认后才发送 |

全部页面与接口需登录访问：密码取自 `MAILLM_PASSWORD`，未设置时首次访问强制设置（scrypt 哈希存储），之后可在「设置 → 安全」修改，修改后其他设备的登录失效；会话为 30 天有效的签名 Cookie，登录失败有次数限制。邮件正文在禁用脚本的沙箱 iframe 中渲染，默认拦截远程图片（追踪像素）。邮箱密码与 API Key 使用 AES-256-GCM 加密存储。

## 开始使用

```bash
pnpm install
pnpm exec playwright install chromium   # AI 浏览器退订需要
pnpm build && pnpm start -H 0.0.0.0     # 或 pnpm dev
```

### Docker

镜像发布在 `ghcr.io/sor85/maillm`，支持 `linux/amd64` 与 `linux/arm64`，已内置 AI 浏览器退订所需的 Chromium。

```bash
docker run -d --name maillm -p 3000:3000 -v maillm-data:/app/data ghcr.io/sor85/maillm:latest
```

或使用仓库中的 [`docker-compose.yml`](./docker-compose.yml)：`docker compose up -d`。数据库、加密密钥与退订截图都保存在 `/app/data`，需挂载持久化卷；容器以 `node` 用户（UID 1000）运行，挂载宿主目录时需保证该用户可写。

打开页面后在 **设置 → 邮箱账户** 添加邮箱（多数服务商需要开启 IMAP 并使用授权码/应用密码），在 **设置 → AI 服务** 选择 OpenAI、Anthropic、Google 或任意 OpenAI 兼容接口并填写模型。

## 环境变量（均可选）

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `DATABASE_URL` | libSQL 地址 | `file:./data/maillm.db` |
| `MAILLM_DATA_DIR` | 加密密钥、品牌图标缓存、退订截图目录 | `data` |
| `MAILLM_PASSWORD` | 访问密码，设置后优先于界面设置的密码，修改后已登录会话全部失效；不设置时首次访问需在页面设置密码 | — |
| `MAILLM_SECRET` | 加密密钥种子；不设置时在数据目录自动生成 `.secret` | — |
| `MAILLM_SYNC_INTERVAL_MINUTES` | 自动同步间隔默认值（分钟），`0` 关闭；可在「设置 → 邮箱账户」中按邮箱单独设置 | `5` |
| `MAILLM_FIRST_SYNC_LIMIT` | 每个邮箱同步的最近邮件数默认值；可在「设置 → 邮箱账户」中按邮箱单独设置 | `200` |
| `MAILLM_AI_CONCURRENCY` | 同时分析的邮件数 | `3` |
| `MAILLM_BROWSER_CONCURRENCY` | 同时运行的退订浏览器数 | `2` |
| `AI_PROVIDER` / `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` / `AI_AGENT_MODEL` | AI 默认配置，界面中保存的设置优先 | — |

## 技术栈

Next.js 16（App Router、Cache Components）· React 19 · Tailwind CSS 4 · shadcn/ui · Motion · Recharts · Tabler Icons · Drizzle ORM + libSQL · ImapFlow · Nodemailer · AI SDK · Playwright

## 许可

[MIT](./LICENSE)
