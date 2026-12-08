"use client"

import { useGlass } from "@/hooks/use-glass"
import { Switch } from "@/components/ui/switch"
import { Section } from "./settings-section"

/** 外观设置：只影响当前浏览器，保存在本地。 */
export function AppearanceSettings() {
  const [glass, setGlass] = useGlass()
  return (
    <div className="text-[13px] leading-5">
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
