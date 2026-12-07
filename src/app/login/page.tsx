import { Suspense } from "react"
import type { Metadata } from "next"
import { LoginView } from "@/components/auth/login-view"

export const metadata: Metadata = { title: "登录 · MailLM" }

export default function LoginPage() {
  return (
    <Suspense>
      <LoginView />
    </Suspense>
  )
}
