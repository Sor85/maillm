"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import useSWR from "swr"
import { toast } from "sonner"
import {
  IconAlertCircle,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconFingerprint,
  IconLanguage,
  IconLoader2,
  IconMailOff,
  IconMessageChatbot,
  IconNotes,
  IconPlugConnected,
  IconRefresh,
  IconServer,
  IconWorldWww,
} from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { useAISettings, type AIPublicSettings } from "@/hooks/use-data"
import { AISpark } from "@/components/mail/indicators"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ActivePill } from "@/components/ui/active-pill"
import { ModelCombobox, type ModelOption } from "./model-combobox"
import { Section } from "./settings-section"

type Provider = AIPublicSettings["provider"]

const PROVIDERS: { id: Provider; label: string; model: string; agent: string; baseURL: string; hint: string }[] = [
  { id: "openai", label: "OpenAI", model: "gpt-5-mini", agent: "gpt-5", baseURL: "https://api.openai.com/v1", hint: "官方 API，Base URL 可留空" },
  { id: "anthropic", label: "Anthropic", model: "claude-haiku-5-5", agent: "claude-sonnet-5-5", baseURL: "https://api.anthropic.com/v1", hint: "Claude 系列模型" },
  { id: "google", label: "Google", model: "gemini-2.5-flash", agent: "gemini-2.5-pro", baseURL: "", hint: "Gemini 系列模型" },
  { id: "openai-compatible", label: "兼容接口", model: "", agent: "", baseURL: "https://api.example.com/v1", hint: "DeepSeek、通义、Ollama、自建网关等 OpenAI 兼容服务，需填写 Base URL" },
]

// 服务商原版 logo，存放在 public/ai-logos；兼容接口不对应具体品牌，使用服务器图标。
// OpenAI 的 SVG 画布四周留白较多，放大后与其他 logo 视觉大小一致
const PROVIDER_LOGOS: Partial<Record<Provider, { src: string; size: string }>> = {
  openai: { src: "/ai-logos/openai.svg", size: "size-[82%]" },
  anthropic: { src: "/ai-logos/anthropic.svg", size: "size-[56%]" },
  google: { src: "/ai-logos/gemini.svg", size: "size-[60%]" },
}

/** 服务商图标：白底方块内放原版 logo，深色主题下保持白底以保证 logo 原色可辨。 */
function ProviderGlyph({ id }: { id: Provider }) {
  const logo = PROVIDER_LOGOS[id]
  return (
    <span
      className={cn(
        "flex size-8 items-center justify-center rounded-lg ring-1 ring-inset",
        logo ? "bg-white ring-black/8" : "bg-muted text-muted-foreground ring-border"
      )}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo.src} alt="" className={cn("object-contain", logo.size)} />
      ) : (
        <IconServer className="size-4" stroke={2} />
      )}
    </span>
  )
}

/** AI 在系统中的用途：同一个模型配置驱动四类能力，退订浏览器可单独指定模型。 */
function UsageMap({ model, agentModel }: { model: string; agentModel: string }) {
  const uses = [
    { icon: IconNotes, label: "邮件摘要与要点", model },
    { icon: IconFingerprint, label: "来源识别与分类", model },
    { icon: IconMessageChatbot, label: "回复生成与收件箱简报", model },
    { icon: IconWorldWww, label: "退订浏览器 Agent", model: agentModel || model, agent: true },
  ]
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {uses.map((u) => {
        const Icon = u.icon
        return (
          <div key={u.label} className="flex items-center gap-2.5 rounded-xl bg-muted/50 px-3 py-2 ring-1 ring-border/60">
            <Icon className="size-4 shrink-0 text-muted-foreground" stroke={1.8} />
            <span className="min-w-0 flex-1 truncate text-[12.5px]">{u.label}</span>
            <span className={cn("max-w-[45%] truncate rounded-md px-1.5 font-mono text-[11px]", u.agent && agentModel ? "bg-accent text-accent-foreground" : "bg-card text-muted-foreground ring-1 ring-border")}>
              {u.model || "未设置"}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** 防抖：输入停止一段时间后才更新，避免每次按键都请求模型列表。 */
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = React.useState(value)
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/**
 * 按表单中当前的服务商、Base URL 和 Key 自动获取模型列表，无需先保存。
 * 密钥只放在请求体里，SWR 的缓存键只记录密钥来源，不含密钥本身。
 */
function useModelList({ provider, baseURL, draftKey, hasStoredKey }: { provider: Provider; baseURL: string; draftKey: string | null | undefined; hasStoredKey: boolean }) {
  const base = useDebounced(baseURL.trim(), 600)
  const key = useDebounced(draftKey, 600)
  const keyReady = key ? true : key === undefined && hasStoredKey
  const baseReady = provider !== "openai-compatible" || !!base
  const keyTag = key ? `draft:${key.length}:${key.slice(-4)}` : "stored"
  const swr = useSWR<{ models: ModelOption[] }>(
    keyReady && baseReady ? ["ai-models", provider, base, keyTag] : null,
    () => api("/api/settings/ai/models", { method: "POST", json: { provider, baseURL: base, ...(key !== undefined ? { apiKey: key || null } : {}) } }),
    { revalidateOnFocus: false, shouldRetryOnError: false, keepPreviousData: false }
  )
  const missing = !keyReady ? "填写 API Key 后自动获取模型列表" : !baseReady ? "填写 Base URL 后自动获取模型列表" : null
  return { ...swr, missing }
}

function ModelStatus({ list }: { list: ReturnType<typeof useModelList> }) {
  const { data, error, isValidating, missing, mutate } = list
  return (
    <div className="flex min-h-7 items-center gap-2 text-[12px]">
      {missing ? (
        <span className="text-muted-foreground">{missing}，也可直接填写模型 ID</span>
      ) : isValidating ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <IconLoader2 className="size-3.5 animate-spin" />
          正在获取模型列表…
        </span>
      ) : error ? (
        <span className="flex min-w-0 items-center gap-1.5 text-[var(--status-critical)]">
          <IconAlertCircle className="size-3.5 shrink-0" />
          <span className="truncate" title={(error as Error).message}>
            {(error as Error).message}
          </span>
        </span>
      ) : data ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="size-1.5 rounded-full bg-[var(--status-good)]" />
          {data.models.length ? `已获取 ${data.models.length} 个可用模型，点击输入框选择或直接输入` : "服务商未返回模型，请直接填写模型 ID"}
        </span>
      ) : null}
      {!missing && (
        <Button type="button" variant="ghost" size="xs" className="ml-auto text-muted-foreground" onClick={() => mutate()} disabled={isValidating}>
          <IconRefresh className={cn(isValidating && "animate-spin")} />
          刷新列表
        </Button>
      )}
    </div>
  )
}

export function AISettingsForm({ actionsSlot }: { actionsSlot?: HTMLElement | null }) {
  const { data, mutate } = useAISettings()
  const [draft, setDraft] = React.useState<Partial<AIPublicSettings> & { apiKey?: string | null }>({})
  const [showKey, setShowKey] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState<null | "run" | { ok: boolean; text: string; ms?: number }>(null)

  if (!data) {
    return (
      <div className="space-y-4 py-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    )
  }

  const v = { ...data, ...draft }
  const provider = PROVIDERS.find((p) => p.id === v.provider) ?? PROVIDERS[3]
  const dirty = Object.keys(draft).length > 0
  const set = <K extends keyof typeof draft>(k: K, val: (typeof draft)[K]) => setDraft((d) => ({ ...d, [k]: val }))

  async function save() {
    setSaving(true)
    try {
      const next = await api<AIPublicSettings>("/api/settings/ai", { method: "PUT", json: draft })
      await mutate(next, { revalidate: false })
      setDraft({})
      toast.success("AI 设置已保存")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function test() {
    if (dirty) await save()
    setTesting("run")
    try {
      const r = await api<{ ok: boolean; text: string; ms: number }>("/api/settings/ai/test", { method: "POST" })
      setTesting({ ok: true, text: r.text, ms: r.ms })
    } catch (e) {
      setTesting({ ok: false, text: (e as Error).message })
    }
  }

  const actions = (
    <>
      {testing && (
        <div className="max-w-[360px] min-w-0 text-[12px]">
          {testing === "run" ? (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <IconLoader2 className="size-3.5 animate-spin" />
              正在请求模型…
            </span>
          ) : (
            <span className={cn("flex items-center gap-1.5", testing.ok ? "text-[var(--status-good)]" : "text-[var(--status-critical)]")}>
              {testing.ok ? <IconCheck className="size-3.5" /> : <IconPlugConnected className="size-3.5" />}
              <span className="truncate">{testing.ok ? `连接正常 · ${testing.ms} ms · 返回「${testing.text}」` : testing.text}</span>
            </span>
          )}
        </div>
      )}
      <Button variant="outline" size="sm" onClick={test} disabled={testing === "run" || saving}>
        <IconPlugConnected />
        测试
      </Button>
      <Button size="sm" onClick={() => save()} disabled={!dirty || saving}>
        {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
        保存
      </Button>
    </>
  )

  return (
    <div>
      {actionsSlot && createPortal(actions, actionsSlot)}
      <Section title="模型服务商" description="通过 Vercel AI SDK 接入。密钥加密存储在本地，也可用环境变量 AI_API_KEY 提供。">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {PROVIDERS.map((p) => {
            const active = v.provider === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => set("provider", p.id)}
                className={cn(
                  "relative flex flex-col items-start gap-2 rounded-xl p-3 text-left ring-1 transition",
                  active ? "bg-card shadow-[var(--panel-shadow)] ring-primary/60" : "bg-muted/40 ring-border/70 hover:bg-card"
                )}
              >
                <ProviderGlyph id={p.id} />
                <span className="text-[13px] font-medium">{p.label}</span>
                {active && (
                  <ActivePill layoutId="provider-check" dep={v.provider} className="absolute top-2.5 right-2.5 flex size-[18px] items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <IconCheck className="size-3" stroke={3} />
                  </ActivePill>
                )}
              </button>
            )
          })}
        </div>
        <p className="text-[12px] text-muted-foreground">{provider.hint}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-base">Base URL{v.provider !== "openai-compatible" && <span className="font-normal text-muted-foreground">（可选，用于代理）</span>}</Label>
            <Input id="ai-base" value={v.baseURL} onChange={(e) => set("baseURL", e.target.value)} placeholder={provider.baseURL || "使用默认地址"} className="font-mono text-[12.5px]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-key">API Key</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="ai-key"
                  type={showKey ? "text" : "password"}
                  value={draft.apiKey ?? ""}
                  onChange={(e) => set("apiKey", e.target.value)}
                  placeholder={data.apiKeySource === "stored" ? "已保存（留空不修改）" : data.apiKeySource === "env" ? "使用环境变量 AI_API_KEY" : "sk-..."}
                  autoComplete="off"
                  className="pr-9 font-mono text-[12.5px]"
                />
                <button type="button" onClick={() => setShowKey((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground" aria-label={showKey ? "隐藏" : "显示"}>
                  {showKey ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
                </button>
              </div>
              {data.apiKeySource === "stored" && (
                <Button type="button" variant="ghost" size="sm" className="h-8 text-destructive" onClick={() => set("apiKey", null)}>
                  清除
                </Button>
              )}
            </div>
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <span className={cn("size-1.5 rounded-full", data.hasApiKey ? "bg-[var(--status-good)]" : "bg-[var(--status-warning)]")} />
              {data.apiKeySource === "stored" ? "已保存加密密钥" : data.apiKeySource === "env" ? "当前使用环境变量中的密钥" : "尚未设置密钥"}
              {draft.apiKey === null && " · 保存后清除"}
            </p>
          </div>
        </div>
      </Section>

      <ModelSection
        provider={provider}
        baseURL={v.baseURL}
        draftKey={draft.apiKey}
        hasStoredKey={data.hasApiKey}
        model={v.model}
        agentModel={v.agentModel}
        onModel={(m) => set("model", m)}
        onAgentModel={(m) => set("agentModel", m)}
      />

      <Section title="行为">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60">
            <AISpark className="mt-0.5 size-5 shrink-0" />
            <span className="flex-1">
              <span className="block text-[13px] font-medium">自动分析新邮件</span>
              <span className="block text-[12px] text-muted-foreground">同步后自动生成摘要、识别来源、分类并判断是否为广告</span>
            </span>
            <Switch checked={v.autoAnalyze} onCheckedChange={(c) => set("autoAnalyze", c)} />
          </label>
          <label className="flex items-start gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60">
            <IconMailOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" stroke={1.8} />
            <span className="flex-1">
              <span className="block text-[13px] font-medium">退订 Agent 读取页面截图</span>
              <span className="block text-[12px] text-muted-foreground">把退订页截图发送给模型辅助判断，需要模型支持图片输入</span>
            </span>
            <Switch checked={v.agentVision} onCheckedChange={(c) => set("agentVision", c)} />
          </label>
          <div className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60 sm:col-span-2">
            <IconLanguage className="mt-0.5 size-5 shrink-0 self-start text-muted-foreground" stroke={1.8} />
            <label htmlFor="ai-lang" className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium">输出语言</span>
              <span className="block text-[12px] text-muted-foreground">摘要、要点、回复草稿与收件箱简报使用的语言，可填写任意语言名称</span>
            </label>
            <Input id="ai-lang" value={v.language} onChange={(e) => set("language", e.target.value)} placeholder="简体中文" className="w-40 shrink-0 bg-card" />
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60 sm:col-span-2">
            <IconLanguage className="mt-0.5 size-5 shrink-0 self-start text-muted-foreground" stroke={1.8} />
            <label htmlFor="ai-translate-lang" className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium">翻译目标语言</span>
              <span className="block text-[12px] text-muted-foreground">邮件详情中「翻译」使用的语言，可填写任意语言名称</span>
            </label>
            <Input
              id="ai-translate-lang"
              value={v.translateLanguage}
              onChange={(e) => set("translateLanguage", e.target.value)}
              placeholder="简体中文"
              className="w-40 shrink-0 bg-card"
            />
          </div>
        </div>
      </Section>
    </div>
  )
}

function ModelSection({
  provider,
  baseURL,
  draftKey,
  hasStoredKey,
  model,
  agentModel,
  onModel,
  onAgentModel,
}: {
  provider: (typeof PROVIDERS)[number]
  baseURL: string
  draftKey: string | null | undefined
  hasStoredKey: boolean
  model: string
  agentModel: string
  onModel: (v: string) => void
  onAgentModel: (v: string) => void
}) {
  const list = useModelList({ provider: provider.id, baseURL, draftKey, hasStoredKey })
  const options = list.data?.models ?? []
  return (
    <Section title="模型" description="日常分析用速度快、成本低的模型；退订浏览器 Agent 需要多步推理，可单独指定更强的模型。">
      <ModelStatus list={list} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ai-model">分析与回复模型</Label>
          <ModelCombobox id="ai-model" value={model} onChange={onModel} options={options} placeholder={provider.model || "模型 ID"} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ai-agent">退订 Agent 模型</Label>
          <ModelCombobox
            id="ai-agent"
            value={agentModel}
            onChange={onAgentModel}
            options={options}
            placeholder={provider.agent ? `留空沿用分析模型，如 ${provider.agent}` : "留空沿用分析模型"}
          />
        </div>
      </div>
      <UsageMap model={model} agentModel={agentModel} />
    </Section>
  )
}
