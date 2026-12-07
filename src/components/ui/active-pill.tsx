"use client"

import * as React from "react"
import { motion, type Transition } from "motion/react"

/**
 * 页面级开关：页面被 Next 的 <Activity> 隐藏时关闭，重新显示后的下一帧再打开。
 * cacheComponents 下切换路由不会卸载旧页面，显示时 layoutId 元素会拿隐藏期间的过期位置做共享布局动画，
 * 表现为高亮块从页面下方滑入；开关关闭期间 ActivePill 按普通元素渲染，不参与布局动画。
 */
const LayoutReadyContext = React.createContext(true)

export function LayoutReady({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = React.useState(false)
  React.useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => {
      cancelAnimationFrame(frame)
      setReady(false)
    }
  }, [])
  return <LayoutReadyContext.Provider value={ready}>{children}</LayoutReadyContext.Provider>
}

/**
 * 选中项高亮块：选中项变化时在同组之间滑动。
 * dep 传当前选中值，只有选中值变化才触发布局动画，数据加载等引起的位置变化直接到位。
 */
export function ActivePill({
  layoutId,
  dep,
  className,
  transition,
  children,
}: {
  layoutId: string
  dep: unknown
  className?: string
  transition?: Transition
  children?: React.ReactNode
}) {
  const ready = React.useContext(LayoutReadyContext)
  if (!ready) return <span className={className}>{children}</span>
  return (
    <motion.span layoutId={layoutId} layoutDependency={dep} className={className} transition={transition}>
      {children}
    </motion.span>
  )
}
