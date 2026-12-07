"use client"

import * as React from "react"
import { IconPhotoOff } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"

const BLOCKED_CSP =
  "default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'; font-src data:; media-src 'none'; form-action 'none'"
const OPEN_CSP = "default-src 'none'; img-src * data: cid:; style-src * 'unsafe-inline'; font-src * data:; form-action 'none'"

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

/** 邮件正文沙箱：禁止脚本，默认拦截远程资源（追踪像素），高度随内容自适应。切换邮件时由父组件按 key 重新挂载。 */
export function MailBody({ html, text }: { html: string | null; text: string | null }) {
  const ref = React.useRef<HTMLIFrameElement>(null)
  const [allowRemote, setAllowRemote] = React.useState(false)
  const [height, setHeight] = React.useState(240)
  const remoteCount = React.useMemo(() => (html ? (html.match(/<img[^>]+src=["']?https?:/gi) ?? []).length : 0), [html])
  const doc = React.useMemo(() => buildDoc(html, text, allowRemote), [html, text, allowRemote])

  React.useEffect(() => {
    const frame = ref.current
    if (!frame) return
    let ro: ResizeObserver | undefined
    const measure = () => {
      const d = frame.contentDocument
      if (!d?.documentElement) return
      setHeight(Math.max(120, d.documentElement.scrollHeight))
    }
    const onLoad = () => {
      measure()
      const d = frame.contentDocument
      if (d?.body) {
        ro = new ResizeObserver(measure)
        ro.observe(d.body)
      }
    }
    frame.addEventListener("load", onLoad)
    return () => {
      frame.removeEventListener("load", onLoad)
      ro?.disconnect()
    }
  }, [doc])

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-border">
      {remoteCount > 0 && !allowRemote && (
        <div className="flex items-center gap-2 border-b border-black/5 bg-amber-50 px-4 py-2 text-[12px] text-amber-900">
          <IconPhotoOff className="size-4 shrink-0" stroke={1.8} />
          <span className="flex-1">已拦截 {remoteCount} 张远程图片，防止发件方追踪打开状态</span>
          <Button size="xs" variant="outline" className="border-amber-900/20 bg-white text-amber-900 hover:bg-amber-100" onClick={() => setAllowRemote(true)}>
            显示图片
          </Button>
        </div>
      )}
      <iframe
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
