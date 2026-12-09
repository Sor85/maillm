"use client"

import { useTheme } from "next-themes"
import { IconCheck, IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react"
import { cn } from "cn"
import { useGlass } from "@/hooks/use-glass"
import { useIsClient } from "@/hooks/use-client"
import { Switch } from "@/components/ui/switch"
import { Section } from "./settings-section"

const THEMES = [
  { id: "light", label: "浅色", icon: IconSun },
  { id: "dark", label: "深色", icon: IconMoon },
  { id: "system", label: "跟随系统", icon: IconDeviceDesktop },
] as const

/** 迷你界面示意：侧栏 + 顶栏 + 两张卡片，颜色写死为对应主题的近似色，不随当前主题变化。 */
function ThemePreview({ mode }: { mode: "light" | "dark" }) {
  const c =
    mode === "light"
      ? { bg: "#eef0f4", panel: "#f7f8fa", card: "#ffffff", line: "#dfe2e8", text: "#2b2f3a", soft: "#c9cdd6" }
      : { bg: "#121318", panel: "#18191f", card: "#22242b", line: "#2c2e36", text: "#e8e9ee", soft: "#41444e" }
  return (
    <svg viewBox="0 0 160 96" className="block h-auto w-full" aria-hidden>
      <rect width="160" height="96" fill={c.bg} />
      <rect x="6" y="8" width="8" height="8" rx="2.5" fill={c.text} />
      <circle cx="13" cy="9" r="1.6" fill="var(--ai)" />
      {[24, 34, 44].map((y) => (
        <rect key={y} x="7" y={y} width="6" height="5" rx="1.5" fill={c.soft} />
      ))}
      <rect x="20" y="4" width="136" height="88" rx="7" fill={c.panel} stroke={c.line} />
      <rect x="28" y="12" width="36" height="5" rx="2.5" fill={c.text} />
      <rect x="28" y="20" width="22" height="3" rx="1.5" fill={c.soft} />
      <rect x="28" y="30" width="78" height="54" rx="5" fill={c.card} stroke={c.line} />
      <rect x="35" y="37" width="40" height="4" rx="2" fill={c.text} />
      {[47, 55, 63].map((y, i) => (
        <rect key={y} x="35" y={y} width={56 - i * 10} height="3" rx="1.5" fill={c.soft} />
      ))}
      <path d="M35 78 Q 50 70 60 74 T 99 68" fill="none" stroke="var(--series-1)" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="111" y="30" width="38" height="25" rx="5" fill={c.card} stroke={c.line} />
      <circle cx="122" cy="42.5" r="6" fill="none" stroke={c.soft} strokeWidth="2.4" />
      <path d="M122 36.5 a6 6 0 0 1 6 6" fill="none" stroke="var(--series-3)" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="111" y="59" width="38" height="25" rx="5" fill={c.card} stroke={c.line} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={117 + i * 7} y={78 - (i + 1) * 3.5} width="4" height={(i + 1) * 3.5} rx="1" fill="var(--series-2)" opacity={0.45 + i * 0.18} />
      ))}
    </svg>
  )
}

/** 外观设置：只影响当前浏览器，保存在本地。 */
export function AppearanceSettings() {
  const [glass, setGlass] = useGlass()
  const { theme, setTheme } = useTheme()
  const mounted = useIsClient()
  const current = mounted ? (theme ?? "system") : null
  return (
    <div className="text-[13px] leading-5">
      <Section title="主题" description="跟随系统时随操作系统的浅色 / 深色设置自动切换。">
        <div role="radiogroup" aria-label="主题" className="grid max-w-[640px] gap-3 sm:grid-cols-3">
          {THEMES.map((t) => {
            const active = current === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(t.id)}
                className={cn(
                  "group relative overflow-hidden rounded-xl text-left ring-1 ring-border transition",
                  active ? "ring-2 ring-primary" : "hover:ring-foreground/25"
                )}
              >
                <div className="relative overflow-hidden border-b">
                  {t.id === "system" ? (
                    <div className="relative">
                      <ThemePreview mode="light" />
                      <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
                        <ThemePreview mode="dark" />
                      </div>
                    </div>
                  ) : (
                    <ThemePreview mode={t.id} />
                  )}
                </div>
                <div className="flex items-center gap-2 bg-card px-3 py-2">
                  <t.icon className="size-4 text-muted-foreground" stroke={1.8} />
                  <span className="flex-1 text-[12.5px] font-medium">{t.label}</span>
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-full ring-1 transition",
                      active ? "bg-primary text-primary-foreground ring-primary" : "ring-border"
                    )}
                  >
                    {active && <IconCheck className="size-3" stroke={3} />}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </Section>
      <Section title="界面效果" description="外观设置保存在当前浏览器，不同设备可分别设置。">
        <label className="flex items-start gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-border/60">
          <span className="flex-1">
            <span className="block text-[13px] font-medium">顶栏毛玻璃</span>
            <span className="block text-[12px] leading-[18px] text-muted-foreground">
              收件箱、邮件详情等顶栏半透明，内容滚动到顶栏下方时模糊透出。关闭后顶栏为不透明底色。
            </span>
          </span>
          <Switch checked={glass} onCheckedChange={setGlass} />
        </label>
      </Section>
    </div>
  )
}
