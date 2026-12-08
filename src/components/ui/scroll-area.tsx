"use client"

import * as React from "react"
import { cn } from "cn"
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui"

// 滚动条规范：轨道透明只画滑块；滑块离边 1px，默认 5px，悬停/拖动 7px（只向内长）；
// 命中区 16px；滑动方向两端各让出 16px（项目最大容器圆角）。间距只在本组件内定义。
function ScrollArea({
  className,
  viewportClassName,
  viewportRef,
  children,
  orientation = "vertical",
  underBar = false,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & {
  viewportClassName?: string
  viewportRef?: React.Ref<HTMLDivElement>
  orientation?: "vertical" | "horizontal" | "both"
  /** 位于 GlassFrame 的浮动顶栏下方：内容顶部让出 --bar-h，滚动条从顶栏下沿开始，吸顶元素用 top: var(--bar-h) */
  underBar?: boolean
}) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      type="hover"
      scrollHideDelay={600}
      className={cn("relative overflow-hidden", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        data-slot="scroll-area-viewport"
        className={cn(
          "size-full rounded-[inherit] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>div]:!block",
          underBar && "scroll-pt-(--bar-h)",
          viewportClassName
        )}
      >
        {/* 用占位块而非视口内边距让出顶栏：各浏览器对滚动容器内边距与 sticky 的处理不一，占位块下吸顶元素统一用 top: var(--bar-h) */}
        {underBar && <div aria-hidden className="h-(--bar-h)" />}
        {children}
      </ScrollAreaPrimitive.Viewport>
      {orientation !== "horizontal" && <ScrollBar orientation="vertical" className={underBar ? "mt-(--bar-h)" : undefined} />}
      {orientation !== "vertical" && <ScrollBar orientation="horizontal" />}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "group/scrollbar z-10 flex touch-none select-none p-px transition-opacity duration-300 data-[state=hidden]:opacity-0 data-[state=visible]:opacity-100",
        "data-[orientation=vertical]:w-4 data-[orientation=vertical]:flex-row data-[orientation=vertical]:justify-end data-[orientation=vertical]:py-4",
        "data-[orientation=horizontal]:h-4 data-[orientation=horizontal]:flex-col data-[orientation=horizontal]:justify-end data-[orientation=horizontal]:px-4",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb
        data-slot="scroll-area-thumb"
        className={cn(
          "relative shrink-0 grow-0 rounded-full bg-foreground/20 transition-[flex-basis,background-color] duration-150",
          "basis-[5px] group-hover/scrollbar:basis-[7px] group-hover/scrollbar:bg-foreground/30 group-active/scrollbar:basis-[7px] group-active/scrollbar:bg-foreground/35"
        )}
      />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  )
}

export { ScrollArea, ScrollBar }
