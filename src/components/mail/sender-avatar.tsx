"use client"

import * as React from "react"
import { cn } from "cn"
import { brandDomain, hashHue, initials } from "@/lib/format"

export function SenderAvatar({
  name,
  address,
  domain,
  size = 36,
  className,
}: {
  name: string
  address?: string | null
  domain?: string | null
  size?: number
  className?: string
}) {
  const brand = brandDomain(domain, address)
  const [failed, setFailed] = React.useState(false)
  const hue = hashHue(brand ?? address ?? name)
  const showImg = brand && !failed
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-medium select-none",
        className
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        background: showImg
          ? "var(--favicon-bg)"
          : `linear-gradient(140deg, oklch(0.78 0.11 ${hue}), oklch(0.62 0.15 ${(hue + 40) % 360}))`,
        color: "white",
        // 只给 favicon 头像描边：浅底图标需要与卡片分界，字母头像的渐变底色自带边界
        boxShadow: showImg ? "inset 0 0 0 1px color-mix(in oklab, var(--foreground) 8%, transparent)" : undefined,
      }}
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/favicon/${brand}`}
          alt=""
          width={Math.round(size * 0.56)}
          height={Math.round(size * 0.56)}
          className="object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        initials(name)
      )}
    </div>
  )
}
