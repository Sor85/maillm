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

// 「现在」按分钟取整：同一分钟内快照值不变，满足 useSyncExternalStore 的稳定性要求
const nowMinute = () => Math.floor(Date.now() / 60_000) * 60_000
function subscribeMinute(cb: () => void) {
  const t = setInterval(cb, 60_000)
  return () => clearInterval(t)
}

/** 当前时间（按分钟取整，每分钟更新）；服务端为 null。 */
export function useNow() {
  return useSyncExternalStore(subscribeMinute, nowMinute, () => null)
}
