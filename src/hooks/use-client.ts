"use client"

import { useSyncExternalStore } from "react"

const noop = () => () => {}

/** 服务端渲染与水合阶段返回 false，挂载到浏览器后返回 true。 */
export function useIsClient() {
  return useSyncExternalStore(noop, () => true, () => false)
}

/** 浏览器本地小时数；服务端为 null。 */
export function useLocalHour() {
  return useSyncExternalStore(noop, () => new Date().getHours(), () => null)
}
