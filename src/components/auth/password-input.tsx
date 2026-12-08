"use client"

import * as React from "react"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { ALLOW_PASSWORD_MANAGER } from "@/lib/password-manager"

/** 带显示/隐藏切换的密码输入框，登录页与设置页共用。 */
export function PasswordInput({
  id,
  value,
  onChange,
  autoFocus,
  autoComplete,
  className,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
  autoComplete: string
  className?: string
}) {
  const [show, setShow] = React.useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        required
        // 本站访问密码，允许密码管理器保存与填充
        {...ALLOW_PASSWORD_MANAGER}
        className={cn("pr-10", className)}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "隐藏密码" : "显示密码"}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
      >
        {show ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
      </button>
    </div>
  )
}
