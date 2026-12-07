import * as React from "react"

/**
 * 设置页分区：标题与说明在上、内容占满宽度。
 * 不用左右分栏，避免说明列很窄而右侧内容很长时左右失衡。
 */
export function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-b py-6 last:border-0">
      <div>
        <h3 className="text-[13.5px] font-semibold">{title}</h3>
        {description && <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  )
}
