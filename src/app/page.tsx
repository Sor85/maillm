import { Suspense } from "react"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { PageFallback } from "@/components/shell/page-fallback"
import { LayoutReady } from "@/components/ui/active-pill"

export default function Home() {
  return (
    <Suspense fallback={<PageFallback />}>
      <LayoutReady>
        <DashboardView />
      </LayoutReady>
    </Suspense>
  )
}
