import { Suspense } from "react"
import type { Metadata } from "next"
import { InboxView } from "@/components/inbox/inbox-view"
import { PageFallback } from "@/components/shell/page-fallback"
import { LayoutReady } from "@/components/ui/active-pill"

export const metadata: Metadata = { title: "收件箱 · MailLM" }

export default function InboxPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <LayoutReady>
        <InboxView />
      </LayoutReady>
    </Suspense>
  )
}
