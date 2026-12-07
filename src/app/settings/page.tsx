import { Suspense } from "react"
import type { Metadata } from "next"
import { SettingsView } from "@/components/settings/settings-view"
import { PageFallback } from "@/components/shell/page-fallback"

export const metadata: Metadata = { title: "设置 · MailLM" }

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SettingsView />
    </Suspense>
  )
}
