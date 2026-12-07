"use client"

import Link from "next/link"
import { motion } from "motion/react"
import { IconArrowRight, IconFingerprint, IconMailOff, IconMessageChatbot, IconNotes, IconPlus } from "@tabler/icons-react"
import { MAIL_PRESETS } from "@/lib/mail/presets"
import { Logo } from "@/components/shell/logo"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"

const FEATURES = [
  { icon: IconNotes, title: "AI 摘要", text: "每封邮件一句话摘要、要点与待办，首页汇总为简报", color: "var(--series-1)" },
  { icon: IconFingerprint, title: "来源识别", text: "识别品牌、机构或个人，自动分类并标注重要度", color: "var(--series-7)" },
  { icon: IconMailOff, title: "一键退订", text: "标准一键请求、退订邮件、AI 后台浏览器三层兜底", color: "var(--series-2)" },
  { icon: IconMessageChatbot, title: "AI 回复", text: "按语气与要点流式生成回复，编辑后直接发送", color: "var(--series-3)" },
]

/** 汇聚示意图：左侧多个邮箱的信件沿曲线流入中央 AI 节点，再分流为摘要、分类、退订三类结果。 */
function FlowIllustration() {
  const inputs = MAIL_PRESETS.slice(0, 5)
  const outputs = [
    { label: "摘要", color: "var(--series-1)" },
    { label: "分类", color: "var(--series-7)" },
    { label: "退订", color: "var(--series-2)" },
    { label: "回复", color: "var(--series-3)" },
  ]
  const W = 520
  const H = 240
  const cx = W / 2
  const cy = H / 2
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-[520px]" aria-hidden>
      <defs>
        <linearGradient id="flow-ai" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ai-from)" />
          <stop offset="0.55" stopColor="var(--ai-via)" />
          <stop offset="1" stopColor="var(--ai-to)" />
        </linearGradient>
        <radialGradient id="flow-glow">
          <stop offset="0" stopColor="var(--ai-via)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--ai-via)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={86} fill="url(#flow-glow)" />
      {inputs.map((p, i) => {
        const y = 28 + i * ((H - 56) / (inputs.length - 1))
        const d = `M 64 ${y} C ${cx - 70} ${y}, ${cx - 90} ${cy}, ${cx - 34} ${cy}`
        return (
          <g key={p.id}>
            <path d={d} fill="none" stroke="var(--border)" strokeWidth={1.5} />
            <motion.path
              d={d}
              fill="none"
              stroke={p.brand}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray="14 400"
              initial={{ strokeDashoffset: 0 }}
              animate={{ strokeDashoffset: -414 }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeIn", delay: i * 0.45 }}
            />
            <rect x={20} y={y - 14} width={44} height={28} rx={8} fill="var(--card)" stroke="var(--border)" />
            <path d={`M 30 ${y - 6} l 12 8 l 12 -8`} fill="none" stroke={p.brand} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            <rect x={29} y={y - 7} width={26} height={15} rx={3} fill="none" stroke={p.brand} strokeWidth={1.8} />
          </g>
        )
      })}
      {outputs.map((o, i) => {
        const y = 48 + i * ((H - 96) / (outputs.length - 1))
        const d = `M ${cx + 34} ${cy} C ${cx + 90} ${cy}, ${cx + 70} ${y}, ${W - 96} ${y}`
        return (
          <g key={o.label}>
            <path d={d} fill="none" stroke="var(--border)" strokeWidth={1.5} />
            <motion.path
              d={d}
              fill="none"
              stroke={o.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray="14 400"
              initial={{ strokeDashoffset: 0 }}
              animate={{ strokeDashoffset: -414 }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut", delay: 1.2 + i * 0.35 }}
            />
            <rect x={W - 96} y={y - 13} width={72} height={26} rx={13} fill="var(--card)" stroke="var(--border)" />
            <circle cx={W - 82} cy={y} r={4} fill={o.color} />
            <text x={W - 72} y={y + 4} fontSize={11.5} fill="var(--foreground)" fontWeight={500}>
              {o.label}
            </text>
          </g>
        )
      })}
      <motion.g
        initial={{ scale: 0.9 }}
        animate={{ scale: [0.96, 1.03, 0.96] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      >
        <rect x={cx - 34} y={cy - 34} width={68} height={68} rx={20} fill="url(#flow-ai)" />
        <path
          fill="white"
          transform={`translate(${cx - 14} ${cy - 14}) scale(1.17)`}
          d="M12 2.5c.4 0 .7.3.8.6l1.2 3.9a4 4 0 0 0 2.6 2.6l3.9 1.2a.8.8 0 0 1 0 1.6l-3.9 1.2a4 4 0 0 0-2.6 2.6l-1.2 3.9a.8.8 0 0 1-1.6 0l-1.2-3.9a4 4 0 0 0-2.6-2.6l-3.9-1.2a.8.8 0 0 1 0-1.6l3.9-1.2A4 4 0 0 0 10 7l1.2-3.9c.1-.3.4-.6.8-.6Z"
        />
      </motion.g>
    </svg>
  )
}

export function Onboarding() {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="relative mx-auto flex max-w-[980px] flex-col items-center px-6 pt-14 pb-12 text-center">
        <div className="pointer-events-none absolute top-0 left-1/2 h-72 w-[640px] -translate-x-1/2 rounded-full opacity-[0.12] blur-3xl ai-gradient" />
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative flex flex-col items-center">
          <Logo size={52} />
          <h1 className="mt-5 text-[30px] leading-tight font-semibold tracking-tight">
            所有邮箱，<span className="ai-text">一个 AI 收件箱</span>
          </h1>
          <p className="mt-3 max-w-[520px] text-[14px] text-muted-foreground">
            通过 IMAP 接入 Gmail、Outlook、QQ、网易等邮箱。邮件在本地存储，AI 负责摘要、识别来源、退订广告和起草回复。
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="relative my-8 flex w-full justify-center"
        >
          <FlowIllustration />
        </motion.div>

        <div className="relative flex gap-2">
          <Button size="lg" asChild className="h-10 px-4">
            <Link href="/settings?add=1">
              <IconPlus />
              添加第一个邮箱
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="h-10 px-4">
            <Link href="/settings?tab=ai">
              配置 AI 服务
              <IconArrowRight />
            </Link>
          </Button>
        </div>

        <div className="relative mt-12 grid w-full gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => {
            const Icon = f.icon
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.06 }}
                className="panel p-4"
              >
                <span
                  className="mb-3 flex size-9 items-center justify-center rounded-xl"
                  style={{ color: f.color, background: `color-mix(in oklab, ${f.color} 13%, transparent)` }}
                >
                  <Icon className="size-5" stroke={1.8} />
                </span>
                <div className="text-[13.5px] font-semibold">{f.title}</div>
                <p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">{f.text}</p>
              </motion.div>
            )
          })}
        </div>
      </div>
    </ScrollArea>
  )
}
