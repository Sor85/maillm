"use client"

import * as React from "react"
import { mutate as globalMutate } from "swr"
import { toast } from "sonner"
import { IconCheck, IconInbox, IconLoader2, IconPencil, IconPlus, IconRefresh, IconSparkles, IconTrash } from "@tabler/icons-react"
import { cn } from "cn"
import { api } from "@/lib/fetcher"
import { COLOR_SLOTS, FALLBACK_CATEGORY, slotColor, type Category } from "@/lib/categories"
import { useAISettings, useCategories, useStats } from "@/hooks/use-data"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

type Draft = Omit<Category, "id">
type DeleteThen = "other" | "reanalyze"

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b py-6 last:border-0 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="text-[13.5px] font-semibold">{title}</h3>
        {description && <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  )
}

/** 分类变更会影响列表筛选、统计与简报，统一刷新全部 SWR 缓存。 */
function refreshAll() {
  void globalMutate(() => true)
}

function reanalyzeToast(affected: number, autoAnalyze?: boolean) {
  if (!affected) return toast.success("没有需要重新分析的邮件")
  toast.success(`${affected} 封邮件已加入重新分析队列`, {
    description: autoAnalyze === false ? "自动分析已关闭，开启后开始处理" : undefined,
  })
}

/** AI 分类管理：增删改分类与判定说明，删除时选择原邮件去向，并可按当前分类重新分析全部邮件。 */
export function CategorySettings() {
  const { list } = useCategories()
  const { data: stats } = useStats()
  const { data: ai } = useAISettings()
  const counts = React.useMemo(() => new Map(stats?.categories.map((c) => [c.category, c.total])), [stats])

  const [editing, setEditing] = React.useState<{ open: boolean; category: Category | null; key: number }>({ open: false, category: null, key: 0 })
  const [removing, setRemoving] = React.useState<Category | null>(null)
  const [reanalyzing, setReanalyzing] = React.useState<"confirm" | "run" | null>(null)

  const openEditor = (category: Category | null) => setEditing((e) => ({ open: true, category, key: e.key + 1 }))

  async function reanalyze() {
    setReanalyzing("run")
    try {
      const r = await api<{ affected: number }>("/api/categories/reanalyze", { method: "POST" })
      reanalyzeToast(r.affected, ai?.autoAnalyze)
      refreshAll()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setReanalyzing(null)
    }
  }

  return (
    <div>
      <Section title="分类" description="AI 依据每个分类的判定说明，为邮件选择最匹配的一项。「其他」是兜底分类，不能删除。">
        <ul className="divide-y overflow-hidden rounded-xl ring-1 ring-border/70">
          {list.map((c) => (
            <li key={c.id} className="group flex items-start gap-3 bg-card/50 px-3.5 py-3">
              <span className="mt-1 size-3 shrink-0 rounded-[4px]" style={{ background: slotColor(c.color) }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] leading-5 font-medium">{c.label}</span>
                  {c.id === FALLBACK_CATEGORY && <span className="rounded bg-muted px-1 text-[10.5px] leading-4 text-muted-foreground">兜底</span>}
                  <span className="text-[11.5px] text-muted-foreground tabular-nums">{counts.get(c.id) ?? 0} 封</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12px] leading-5 text-muted-foreground">{c.description}</p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button variant="ghost" size="icon-sm" aria-label={`编辑${c.label}`} onClick={() => openEditor(c)}>
                  <IconPencil />
                </Button>
                {c.id !== FALLBACK_CATEGORY && (
                  <Button variant="ghost" size="icon-sm" aria-label={`删除${c.label}`} onClick={() => setRemoving(c)} className="hover:text-destructive">
                    <IconTrash />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" onClick={() => openEditor(null)}>
          <IconPlus />
          新增分类
        </Button>
      </Section>

      <Section title="重新分类" description="修改分类后，已分析的邮件保持原有分类，新邮件按最新分类判定。">
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 p-3.5 ring-1 ring-border/60">
          <IconSparkles className="size-5 shrink-0 text-muted-foreground" stroke={1.8} />
          <p className="min-w-0 flex-1 text-[12.5px] leading-5">
            按当前分类重新分析全部已分析邮件，摘要与要点会一并重新生成，消耗相应 token。
          </p>
          <Button size="sm" onClick={() => setReanalyzing("confirm")} disabled={reanalyzing === "run"}>
            {reanalyzing === "run" ? <IconLoader2 className="animate-spin" /> : <IconRefresh />}
            立即重新分类
          </Button>
        </div>
      </Section>

      <CategoryEditor
        key={editing.key}
        open={editing.open}
        category={editing.category}
        taken={list.filter((c) => c.id !== editing.category?.id).map((c) => c.label)}
        onOpenChange={(open) => setEditing((e) => ({ ...e, open }))}
      />

      <DeleteDialog category={removing} count={removing ? (counts.get(removing.id) ?? 0) : 0} autoAnalyze={ai?.autoAnalyze} onClose={() => setRemoving(null)} />

      <AlertDialog open={reanalyzing === "confirm"} onOpenChange={(o) => !o && setReanalyzing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>重新分类全部邮件？</AlertDialogTitle>
            <AlertDialogDescription>
              {stats ? `${stats.totals.analyzed} 封已分析邮件` : "全部已分析邮件"}将按当前分类重新分析，摘要、要点与重要度会一并更新。邮件较多时需要排队处理一段时间。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={reanalyze}>重新分类</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function CategoryEditor({
  open,
  category,
  taken,
  onOpenChange,
}: {
  open: boolean
  category: Category | null
  taken: string[]
  onOpenChange: (open: boolean) => void
}) {
  const [draft, setDraft] = React.useState<Draft>(() => category ?? { label: "", description: "", color: 1 })
  const [saving, setSaving] = React.useState(false)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const label = draft.label.trim()
  const duplicate = taken.includes(label)
  const valid = !!label && !!draft.description.trim() && !duplicate

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    try {
      await api(category ? `/api/categories/${category.id}` : "/api/categories", { method: category ? "PATCH" : "POST", json: draft })
      toast.success(category ? "分类已更新" : `已新增分类「${label}」`)
      refreshAll()
      onOpenChange(false)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{category ? `编辑分类「${category.label}」` : "新增分类"}</DialogTitle>
            <DialogDescription>判定说明会写入 AI 分析提示词，描述越具体，分类越准确。</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="cat-label">名称</Label>
            <Input id="cat-label" autoFocus value={draft.label} maxLength={8} onChange={(e) => set("label", e.target.value)} placeholder="例如：出行" aria-invalid={duplicate || undefined} />
            {duplicate && <p className="text-[12px] text-destructive">已存在同名分类</p>}
          </div>

          <div className="space-y-1.5">
            <Label>颜色</Label>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  aria-label={`颜色 ${slot || "灰"}`}
                  aria-pressed={draft.color === slot}
                  onClick={() => set("color", slot)}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-lg ring-offset-2 ring-offset-background transition",
                    draft.color === slot ? "ring-2 ring-foreground/70" : "hover:ring-2 hover:ring-foreground/20"
                  )}
                  style={{ background: slotColor(slot) }}
                >
                  {draft.color === slot && <IconCheck className="size-3.5 text-white" stroke={3} />}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">判定说明</Label>
            <Textarea
              id="cat-desc"
              value={draft.description}
              maxLength={200}
              onChange={(e) => set("description", e.target.value)}
              placeholder="例如：机票、火车票、酒店预订与行程变更"
              className="min-h-20 text-[13px]"
            />
            <p className="text-right text-[11px] text-muted-foreground tabular-nums">{draft.description.length}/200</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving ? <IconLoader2 className="animate-spin" /> : <IconCheck />}
              {category ? "保存" : "新增"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const DELETE_OPTIONS: { id: DeleteThen; label: string; description: string; icon: typeof IconInbox }[] = [
  { id: "other", label: "归入「其他」", description: "立即生效，不消耗 token", icon: IconInbox },
  { id: "reanalyze", label: "立即重新分析", description: "按剩余分类重新判定，消耗 token", icon: IconSparkles },
]

function DeleteDialog({ category, count, autoAnalyze, onClose }: { category: Category | null; count: number; autoAnalyze?: boolean; onClose: () => void }) {
  const [then, setThen] = React.useState<DeleteThen>("other")
  const [busy, setBusy] = React.useState(false)

  async function remove() {
    if (!category) return
    setBusy(true)
    try {
      const r = await api<{ affected: number }>(`/api/categories/${category.id}?then=${count ? then : "other"}`, { method: "DELETE" })
      if (count && then === "reanalyze") reanalyzeToast(r.affected, autoAnalyze)
      else toast.success(count ? `已删除「${category.label}」，${r.affected} 封邮件归入「其他」` : `已删除「${category.label}」`)
      refreshAll()
      onClose()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog
      open={!!category}
      onOpenChange={(o) => {
        if (!o) {
          onClose()
          setThen("other")
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除分类「{category?.label}」？</AlertDialogTitle>
          <AlertDialogDescription>{count ? `该分类下有 ${count} 封邮件，删除后这些邮件的去向：` : "该分类下没有邮件。"}</AlertDialogDescription>
        </AlertDialogHeader>
        {!!count && (
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
            {DELETE_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={then === o.id}
                onClick={() => setThen(o.id)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl p-3 text-left ring-1 transition",
                  then === o.id ? "bg-accent/60 ring-2 ring-foreground/60" : "ring-border hover:bg-muted/50"
                )}
              >
                <o.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" stroke={1.8} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{o.label}</span>
                  <span className="block text-[11.5px] text-muted-foreground">{o.description}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
          <Button variant="destructive" onClick={remove} disabled={busy}>
            {busy && <IconLoader2 className="animate-spin" />}
            删除
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
