import { Suspense } from "react"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { PageFallback } from "@/components/shell/page-fallback"

export default function Home() {
  return (
    <Suspense fallback={<PageFallback />}>
      <DashboardView />
    </Suspense>
  )
}
