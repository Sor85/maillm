import { Suspense } from "react"
import type { Metadata } from "next"
import { SubscriptionsView } from "@/components/subscriptions/subscriptions-view"
import { PageFallback } from "@/components/shell/page-fallback"

export const metadata: Metadata = { title: "订阅管理 · MailLM" }

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SubscriptionsView />
    </Suspense>
  )
}
