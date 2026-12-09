import { cn } from "cn"

/** 页面标题栏：内层与页面内容使用同一最大宽度与水平内边距，宽屏下标题与内容左缘对齐。 */
export function PageHeader({
  title,
  description,
  icon,
  actions,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  icon?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <header className={cn("shrink-0", className)}>
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-6 pt-5 pb-4">
        {icon && (
          <div className="flex size-9 items-center justify-center rounded-xl bg-muted text-foreground/80 ring-1 ring-border">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] leading-6 font-semibold tracking-tight">{title}</h1>
          {description && <p className="truncate text-[12.5px] leading-5 text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
