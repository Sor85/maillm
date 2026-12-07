"use client"

import * as React from "react"
import { IconCheck } from "@tabler/icons-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"

export interface ModelOption {
  id: string
  label?: string
}

/**
 * 模型输入框：可直接输入任意模型 ID，聚焦时展开服务商返回的模型列表，输入内容即筛选。
 * 列表为空（未获取或服务商不提供）时退化为普通输入框。
 */
export function ModelCombobox({
  id,
  value,
  onChange,
  options,
  placeholder,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  options: ModelOption[]
  placeholder?: string
}) {
  const [open, setOpen] = React.useState(false)
  // 聚焦后未输入时展示全部模型，开始输入后才按输入内容筛选
  const [query, setQuery] = React.useState<string | null>(null)
  const [active, setActive] = React.useState(0)
  const anchorRef = React.useRef<HTMLDivElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState<number>()

  const filtered = React.useMemo(() => {
    const q = query?.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.id.toLowerCase().includes(q) || o.label?.toLowerCase().includes(q))
  }, [options, query])

  const show = open && options.length > 0

  function openList() {
    setWidth(anchorRef.current?.offsetWidth)
    setQuery(null)
    setActive(Math.max(0, options.findIndex((o) => o.id === value)))
    setOpen(true)
  }

  function pick(o: ModelOption) {
    onChange(o.id)
    setOpen(false)
  }

  React.useEffect(() => {
    if (!show) return
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active, show])

  return (
    <Popover open={show} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={anchorRef}>
          <Input
            id={id}
            value={value}
            role="combobox"
            aria-expanded={show}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            className="font-mono text-[12.5px]"
            onFocus={openList}
            onClick={() => !open && openList()}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              onChange(e.target.value)
              setQuery(e.target.value)
              setActive(0)
              if (!open) {
                setWidth(anchorRef.current?.offsetWidth)
                setOpen(true)
              }
            }}
            onKeyDown={(e) => {
              if (!show) {
                if (e.key === "ArrowDown") {
                  e.preventDefault()
                  openList()
                }
                return
              }
              if (e.key === "ArrowDown") {
                e.preventDefault()
                setActive((i) => Math.min(filtered.length - 1, i + 1))
              } else if (e.key === "ArrowUp") {
                e.preventDefault()
                setActive((i) => Math.max(0, i - 1))
              } else if (e.key === "Enter" && filtered[active]) {
                e.preventDefault()
                pick(filtered[active])
              } else if (e.key === "Escape") {
                e.preventDefault()
                setOpen(false)
              }
            }}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="gap-0 p-0"
        style={{ width }}
        // 焦点留在输入框，继续输入即筛选；点击输入框本身不算外部点击
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
        // 点击列表或拖动滚动条时不让输入框失焦
        onMouseDown={(e) => e.preventDefault()}
      >
        {filtered.length ? (
          <ScrollArea className="max-h-64 rounded-[inherit]" viewportClassName="max-h-64">
            <div ref={listRef} role="listbox" className="p-1 pr-3">
              {filtered.map((o, i) => (
                <div
                  key={o.id}
                  role="option"
                  data-index={i}
                  aria-selected={o.id === value}
                  onClick={() => pick(o)}
                  onMouseMove={() => setActive(i)}
                  className={cn("flex items-center gap-2 rounded-md px-2 py-1.5", i === active && "bg-muted")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[12px]">{o.id}</span>
                    {o.label && <span className="block truncate text-[11px] text-muted-foreground">{o.label}</span>}
                  </span>
                  {o.id === value && <IconCheck className="size-3.5 shrink-0 text-foreground" stroke={2.2} />}
                </div>
              ))}
            </div>
          </ScrollArea>
        ) : (
          <div className="px-3 py-2.5 text-[12px] text-muted-foreground">没有匹配的模型，将使用输入的模型 ID</div>
        )}
        <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">
          {query?.trim() ? `${filtered.length} / ${options.length} 个模型` : `${options.length} 个模型`} · ↑↓ 选择，Enter 确认
        </div>
      </PopoverContent>
    </Popover>
  )
}
