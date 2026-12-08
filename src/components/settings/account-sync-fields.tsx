"use client"

import * as React from "react"
import { cn } from "cn"
import { NO_PASSWORD_MANAGER } from "@/lib/password-manager"
import { ActivePill } from "@/components/ui/active-pill"

export type SyncValue = { intervalMinutes: number; limit: number }

const INTERVALS = [
  { value: 0, label: "关闭" },
  { value: 1, label: "1 分钟" },
  { value: 5, label: "5 分钟" },
  { value: 15, label: "15 分钟" },
  { value: 30, label: "30 分钟" },
  { value: 60, label: "1 小时" },
]

const LIMITS = [100, 200, 500, 1000].map((n) => ({ value: n, label: `${n} 封` }))

const INTERVAL_RANGE = { min: 1, max: 1440 }
const LIMIT_RANGE = { min: 20, max: 20000 }

const inRange = (n: number, r: { min: number; max: number }) => Number.isInteger(n) && n >= r.min && n <= r.max

/** 间隔简述，用于卡片底栏与折叠标题 */
export function intervalText(minutes: number) {
  if (minutes <= 0) return "自动同步关闭"
  return minutes % 60 === 0 ? `每 ${minutes / 60} 小时` : `每 ${minutes} 分钟`
}

/** 两项都在允许范围内（间隔 0 表示关闭）才可保存 */
export function syncValid(v: SyncValue) {
  return (v.intervalMinutes === 0 || inRange(v.intervalMinutes, INTERVAL_RANGE)) && inRange(v.limit, LIMIT_RANGE)
}

/** 分段选择加自定义输入，同一行排列：预设之外的值显示在输入框中，越界时提示范围。 */
function ChoiceField({
  id,
  value,
  options,
  range,
  unit,
  onChange,
}: {
  id: string
  value: number
  options: { value: number; label: string }[]
  range: { min: number; max: number }
  unit: string
  onChange: (n: number) => void
}) {
  const [custom, setCustom] = React.useState(options.some((o) => o.value === value) ? "" : String(value))
  const invalid = !!custom && !inRange(Number(custom), range)
  // 自定义有值时高亮落在最后一格，越界时不高亮
  const active = custom ? (invalid ? null : "custom") : value
  return (
    <>
      <div role="radiogroup" className="mt-2 inline-flex max-w-full rounded-lg bg-muted p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active === o.value}
            onClick={() => {
              setCustom("")
              onChange(o.value)
            }}
            className={cn(
              "relative h-6 shrink-0 rounded-md px-2 text-[12px] whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              active === o.value && "font-medium text-foreground"
            )}
          >
            {active === o.value && <ActivePill layoutId={`sync-${id}`} dep={active} className="absolute inset-0 rounded-md bg-background shadow-sm" />}
            <span className="relative">{o.label}</span>
          </button>
        ))}
        {/* 最后一格是自定义输入：外观与选项一致，聚焦时浅色底提示可输入 */}
        <label
          className={cn(
            "relative flex h-6 shrink-0 items-center gap-0.5 rounded-md px-2 text-[12px] text-muted-foreground transition-colors focus-within:bg-background/60 hover:text-foreground",
            active === "custom" && "font-medium text-foreground",
            invalid && "text-destructive hover:text-destructive"
          )}
        >
          {active === "custom" && <ActivePill layoutId={`sync-${id}`} dep={active} className="absolute inset-0 rounded-md bg-background shadow-sm" />}
          <input
            {...NO_PASSWORD_MANAGER}
            value={custom}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, "")
              setCustom(raw)
              // 越界时由父组件按 syncValid 禁用保存；清空输入时保留原值
              if (raw) onChange(Number(raw))
            }}
            inputMode="numeric"
            placeholder="自定义"
            aria-label={`自定义（${unit}）`}
            aria-invalid={invalid}
            // 空时容纳三个汉字的占位文字，有值时按数字位数收放
            style={{ width: custom ? `${custom.length + 0.5}ch` : "3em" }}
            className="relative min-w-0 bg-transparent text-[12px] tabular-nums outline-none placeholder:text-muted-foreground"
          />
          <span className="relative text-[11px] font-normal opacity-80">{unit}</span>
        </label>
      </div>
      {invalid && (
        <p className="mt-1.5 text-[11.5px] text-destructive">
          自定义值需在 {range.min} 到 {range.max} {unit}之间
        </p>
      )}
    </>
  )
}

/** 邮箱的同步间隔与同步数量，嵌在添加 / 编辑邮箱弹窗中。 */
export function AccountSyncFields({ value, onChange, editing }: { value: SyncValue; onChange: (v: SyncValue) => void; editing: boolean }) {
  return (
    <div className="space-y-3.5 rounded-xl bg-muted/40 p-3">
      <div>
        <div className="text-[12px] font-medium">自动同步间隔</div>
        <div className="truncate text-[11.5px] text-muted-foreground">按间隔增量同步收件箱，关闭后仅在手动同步时拉取</div>
        <ChoiceField id="interval" value={value.intervalMinutes} options={INTERVALS} range={INTERVAL_RANGE} unit="分钟" onChange={(n) => onChange({ ...value, intervalMinutes: n })} />
      </div>
      <div>
        <div className="text-[12px] font-medium">同步邮件数量</div>
        <div className="truncate text-[11.5px] text-muted-foreground">
          {editing ? "调大后在后台补拉更早的邮件并进行 AI 分析，调小不删除已同步的邮件" : "同步收件箱最近的邮件，同步到的邮件都会进行 AI 分析"}
        </div>
        <ChoiceField id="limit" value={value.limit} options={LIMITS} range={LIMIT_RANGE} unit="封" onChange={(n) => onChange({ ...value, limit: n })} />
      </div>
    </div>
  )
}
