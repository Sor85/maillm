import { Suspense } from "react"
import { AppRail } from "@/components/shell/app-rail"
import { SettingsDialog } from "@/components/settings/settings-dialog"

/** 登录后的应用外壳：左侧导航栏 + 圆角内容面板，并挂载全局设置窗口。登录页不在此分组内。 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-full">
      <AppRail />
      <main className="flex min-w-0 flex-1 flex-col py-2 pr-2">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background shadow-[var(--panel-shadow)] ring-1 ring-border">
          {children}
        </div>
      </main>
      {/* 设置窗口读取地址参数，需在 Suspense 内 */}
      <Suspense>
        <SettingsDialog />
      </Suspense>
    </div>
  )
}
