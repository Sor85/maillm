"use client"

import { useSearchParams } from "next/navigation"

export type SettingsTab = "accounts" | "ai" | "categories" | "automation" | "reading" | "appearance" | "security" | "about"
export const SETTINGS_TABS: SettingsTab[] = ["accounts", "ai", "categories", "automation", "reading", "appearance", "security", "about"]

/**
 * 设置以模态窗口呈现，状态放在地址参数 `settings=<页签>` 上：任意页面都能打开，刷新后保持打开。
 * 用原生 History API 改地址（Next 会同步 useSearchParams），不触发页面导航与数据重新请求。
 * 打开时新增一条历史记录，浏览器后退即关闭；切换页签与关闭只替换当前记录。
 */
function write(mutate: (p: URLSearchParams) => void, push: boolean) {
  const params = new URLSearchParams(window.location.search)
  mutate(params)
  const qs = params.toString()
  const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`
  if (push) window.history.pushState(null, "", url)
  else window.history.replaceState(null, "", url)
}

/** 打开设置；add 为 true 时同时打开「添加邮箱」对话框。 */
export function openSettings(tab: SettingsTab = "accounts", opts?: { add?: boolean }) {
  const already = new URLSearchParams(window.location.search).has("settings")
  write((p) => {
    p.set("settings", tab)
    if (opts?.add) p.set("add", "1")
  }, !already)
}

export function setSettingsTab(tab: SettingsTab) {
  write((p) => p.set("settings", tab), false)
}

export function closeSettings() {
  write((p) => {
    p.delete("settings")
    p.delete("add")
  }, false)
}

/** 「添加邮箱」对话框关闭后去掉 add 参数，刷新时不再自动弹出。 */
export function clearSettingsAdd() {
  write((p) => p.delete("add"), false)
}

/** 读取当前设置窗口状态：tab 为 null 表示未打开。需在 Suspense 内使用。 */
export function useSettingsModal() {
  const sp = useSearchParams()
  const raw = sp.get("settings")
  const tab: SettingsTab | null = raw === null ? null : SETTINGS_TABS.includes(raw as SettingsTab) ? (raw as SettingsTab) : "accounts"
  return { tab, add: sp.get("add") === "1" }
}
