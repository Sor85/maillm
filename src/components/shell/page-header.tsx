import { cn } from "cn"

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
    <header className={cn("flex shrink-0 items-center gap-3 px-6 pt-5 pb-4", className)}>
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
    </header>
  )
}
