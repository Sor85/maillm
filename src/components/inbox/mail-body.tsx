"use client"

import * as React from "react"
import { IconChevronDown, IconPhotoOff } from "@tabler/icons-react"
import { cn } from "cn"
import type { MessageDetail } from "@/hooks/use-data"
import { Button } from "@/components/ui/button"
import { openSettings } from "@/hooks/use-settings-modal"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const BLOCKED_CSP =
  "default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'; font-src data:; media-src 'none'; form-action 'none'"
const OPEN_CSP = "default-src 'none'; img-src * data: cid:; style-src * 'unsafe-inline'; font-src * data:; form-action 'none'"

const AMBER_BUTTON = "border-amber-900/20 bg-white text-amber-900 hover:bg-amber-100"

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

function linkify(s: string) {
  return s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
}

function buildDoc(html: string | null, text: string | null, allowRemote: boolean) {
  const body = html ?? `<div class="plain">${linkify(escapeHtml(text ?? ""))}</div>`
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${allowRemote ? OPEN_CSP : BLOCKED_CSP}">
<base target="_blank">
<style>
  html,body{margin:0;padding:0;background:#fff;color:#1f2328;}
  body{font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;padding:20px;overflow-wrap:anywhere;}
  img{max-width:100%;height:auto;}
  table{max-width:100%!important;}
  .plain{white-space:pre-wrap;}
  a{color:#4f46e5;}
  blockquote{margin:0 0 0 .5em;padding-left:.8em;border-left:3px solid #e5e7eb;color:#57606a;}
</style></head><body>${body}</body></html>`
}

/**
 * 邮件正文沙箱：禁止脚本，按设置中的远程图片策略决定是否拦截远程资源（追踪像素），高度随内容自适应。
 * 切换邮件时由父组件按 key 重新挂载。
 */
export function MailBody({
  html,
  text,
  sender,
  policy,
  onTrust,
}: {
  html: string | null
  text: string | null
  sender: string
  policy: MessageDetail["remoteImages"]
  /** 把地址或域名加入可信名单，成功返回 true */
  onTrust: (entry: string) => Promise<boolean>
}) {
  const ref = React.useRef<HTMLIFrameElement>(null)
  const [shown, setShown] = React.useState(false)
  const allowRemote = shown || policy.autoLoad
  const domain = sender.split("@")[1]
  const [height, setHeight] = React.useState(240)
  const remoteCount = React.useMemo(() => (html ? (html.match(/<img[^>]+src=["']?https?:/gi) ?? []).length : 0), [html])
  const doc = React.useMemo(() => buildDoc(html, text, allowRemote), [html, text, allowRemote])

  React.useEffect(() => {
    const frame = ref.current
    if (!frame) return
    let ro: ResizeObserver | undefined
    let raf = 0
    const measure = () => {
      const d = frame.contentDocument
      if (!d?.documentElement) return
      setHeight(Math.max(120, d.documentElement.scrollHeight))
    }
    // load 要等远程图片全部加载完才触发，期间会以默认高度显示带滚动条的半截正文；
    // 文档解析完（readyState 离开 loading）就先量一次并开始监听，图片加载后的高度变化交给 ResizeObserver
    const attach = () => {
      const d = frame.contentDocument
      if (ro || !d?.body || d.URL !== "about:srcdoc" || d.readyState === "loading") return !!ro
      measure()
      ro = new ResizeObserver(measure)
      ro.observe(d.body)
      return true
    }
    const poll = () => {
      if (!attach()) raf = requestAnimationFrame(poll)
    }
    poll()
    const onLoad = () => {
      attach()
      measure()
    }
    frame.addEventListener("load", onLoad)
    return () => {
      cancelAnimationFrame(raf)
      frame.removeEventListener("load", onLoad)
      ro?.disconnect()
    }
  }, [doc])

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-border">
      {remoteCount > 0 && !allowRemote && (
        <div className="flex items-center gap-2 border-b border-black/5 bg-amber-50 px-4 py-2 text-[12px] text-amber-900">
          <IconPhotoOff className="size-4 shrink-0" stroke={1.8} />
          <span className="flex-1">
            已拦截 {remoteCount} 张远程图片，防止发件方追踪打开状态
            {policy.mode !== "always" && (
              <>
                {" · "}
                <button type="button" onClick={() => openSettings("reading")} className="underline underline-offset-2 hover:text-amber-950">
                  加载策略
                </button>
              </>
            )}
          </span>
          <div className="flex shrink-0">
            <Button
              size="xs"
              variant="outline"
              className={cn(AMBER_BUTTON, policy.mode === "trusted" && sender && "rounded-r-none")}
              onClick={() => setShown(true)}
            >
              显示图片
            </Button>
            {/* 「可信来源自动加载」模式下才能通过信任发件人生效，其余模式不提供该入口 */}
            {policy.mode === "trusted" && sender && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="xs" variant="outline" className={cn(AMBER_BUTTON, "-ml-px rounded-l-none px-1")} aria-label="更多加载选项">
                    <IconChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="text-[11.5px] font-normal text-muted-foreground">加入可信名单后自动加载图片</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => void onTrust(sender).then((ok) => ok && setShown(true))}>
                    <span className="truncate">始终显示 {sender} 的图片</span>
                  </DropdownMenuItem>
                  {domain && (
                    <DropdownMenuItem onSelect={() => void onTrust(domain).then((ok) => ok && setShown(true))}>
                      <span className="truncate">始终显示 {domain} 的图片</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      )}
      <iframe
        key={doc}
        ref={ref}
        title="邮件正文"
        srcDoc={doc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        className="block w-full border-0"
        style={{ height }}
      />
    </div>
  )
}
