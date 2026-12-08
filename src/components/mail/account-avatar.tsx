"use client"

import * as React from "react"
import { IconMail } from "@tabler/icons-react"
import { cn } from "cn"
import { hashHue } from "@/lib/format"
import { PROVIDER_LOGOS } from "@/lib/mail/presets"

// 坐标基于 40×40 画布：字母圆居左上，服务商圆徽标居右下
const MAIN = { x: 16, y: 16, r: 15.5 }
const BADGE = { x: 30.5, y: 30.5, r: 9 }
const FILLET = 4
const BADGE_INSET = 1.75

/**
 * 两圆并集加凹形圆角过渡的轮廓，让徽标像从字母圆中渗出的水滴。
 * 过渡圆同时外切两圆，两条公切弧把它们连成一个整体。
 */
function fusedPath(a: typeof MAIN, b: typeof BADGE, rf: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d = Math.hypot(dx, dy)
  const [ux, uy] = [dx / d, dy / d]
  const [ra, rb] = [a.r + rf, b.r + rf]
  const along = (ra * ra - rb * rb + d * d) / (2 * d)
  const h = Math.sqrt(ra * ra - along * along)
  const tangents = (side: 1 | -1) => {
    const fx = a.x + ux * along - uy * h * side
    const fy = a.y + uy * along + ux * h * side
    return [
      [a.x + ((fx - a.x) * a.r) / ra, a.y + ((fy - a.y) * a.r) / ra],
      [b.x + ((fx - b.x) * b.r) / rb, b.y + ((fy - b.y) * b.r) / rb],
    ]
  }
  const p = (pt: number[]) => `${pt[0].toFixed(2)} ${pt[1].toFixed(2)}`
  const [[a1, b1], [a2, b2]] = [tangents(1), tangents(-1)]
  return (
    `M${p(a1)}A${a.r} ${a.r} 0 1 1 ${p(a2)}` +
    `A${rf} ${rf} 0 0 0 ${p(b2)}` +
    `A${b.r} ${b.r} 0 1 1 ${p(b1)}` +
    `A${rf} ${rf} 0 0 0 ${p(a1)}Z`
  )
}

const SHAPE = fusedPath(MAIN, BADGE, FILLET)
const pct = (v: number) => `${(v / 40) * 100}%`

/** 预加载头像图片，加载成功后才返回地址；无地址或加载失败时返回 null，继续显示字母 */
function useLoadedImage(src?: string | null) {
  const [loaded, setLoaded] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!src) return
    let alive = true
    const img = new Image()
    img.onload = () => alive && setLoaded(src)
    img.src = src
    return () => {
      alive = false
    }
  }, [src])
  return src && loaded === src ? src : null
}

/** 邮箱账户头像：渐变字母圆（或头像照片）与服务商 logo 徽标融为一体。 */
export function AccountAvatar({
  name,
  email,
  provider,
  src,
  size = 40,
  className,
}: {
  name?: string | null
  email: string
  provider: string
  /** 头像图片地址，见 /api/accounts/[id]/avatar */
  src?: string | null
  size?: number
  className?: string
}) {
  const id = React.useId()
  const hue = hashHue(email)
  const logo = PROVIDER_LOGOS[provider]
  const [failed, setFailed] = React.useState(false)
  const showLogo = logo && !failed
  const photo = useLoadedImage(src)
  const disk = BADGE.r - BADGE_INSET
  return (
    <span className={cn("relative block shrink-0 select-none", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={`oklch(0.78 0.11 ${hue})`} />
            <stop offset="1" stopColor={`oklch(0.62 0.15 ${(hue + 40) % 360})`} />
          </linearGradient>
        </defs>
        <path d={SHAPE} fill={`url(#${id})`} />
        {photo && (
          <>
            <clipPath id={`${id}-clip`}>
              <path d={SHAPE} />
            </clipPath>
            {/* 照片以字母圆为中心铺满，徽标与字母圆之间的过渡区域也由照片填充 */}
            <image
              href={photo}
              x={MAIN.x - 20}
              y={MAIN.y - 20}
              width={40}
              height={40}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${id}-clip)`}
            />
          </>
        )}
        <circle cx={BADGE.x} cy={BADGE.y} r={disk} fill="white" />
      </svg>
      <span
        hidden={!!photo}
        className="absolute flex items-center justify-center font-semibold text-white"
        style={{
          left: pct(MAIN.x - MAIN.r),
          top: pct(MAIN.y - MAIN.r),
          width: pct(MAIN.r * 2),
          height: pct(MAIN.r * 2),
          fontSize: Math.round(size * 0.34),
        }}
      >
        {[...(name || email).trim()][0]?.toUpperCase() ?? "?"}
      </span>
      <span
        className="absolute flex items-center justify-center overflow-hidden rounded-full text-muted-foreground"
        style={{ left: pct(BADGE.x - disk), top: pct(BADGE.y - disk), width: pct(disk * 2), height: pct(disk * 2) }}
      >
        {showLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo.src}
            alt=""
            className={cn("object-contain", logo.full ? "size-full object-cover" : "size-[72%]")}
            onError={() => setFailed(true)}
          />
        ) : (
          <IconMail className="size-[70%]" stroke={2} />
        )}
      </span>
    </span>
  )
}

/**
 * 收件账户角标：叠在发件人头像右下角的小圆头像，区分邮件来自哪个邮箱。
 * 默认尺寸与 40px 账户头像上的服务商徽标一致：内圆约 14.5px，加 2px 描边外径约 18px。
 * 不画服务商徽标，只显示账户头像；头像未加载时用与账户头像同色系的字母圆。
 */
export function AccountBadge({ name, email, src, size = (BADGE.r - BADGE_INSET) * 2, className }: { name?: string | null; email: string; src?: string | null; size?: number; className?: string }) {
  const hue = hashHue(email)
  const photo = useLoadedImage(src)
  return (
    <span
      title={`收件账户：${email}`}
      className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white ring-2 ring-background select-none", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.56),
        background: `linear-gradient(135deg, oklch(0.78 0.11 ${hue}), oklch(0.62 0.15 ${(hue + 40) % 360}))`,
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        ([...(name || email).trim()][0]?.toUpperCase() ?? "?")
      )}
    </span>
  )
}
