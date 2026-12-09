/**
 * 邮件正文的「保留格式」翻译：在正文 iframe 的 DOM 中按块切段，只把文字交给模型，译文再写回原位置。
 * 段内的链接、加粗等行内元素以 <gN>…</gN> 占位，代码以 <cN>…</cN> 占位（不翻译），图片、换行等以 <xN/> 占位；
 * 写回时按占位克隆原元素，属性与样式原样保留，块级结构、表格布局和图片不经过模型。
 * 本文件不依赖服务端，接口也从这里引用长度上限。
 */

/** 整封邮件参与翻译的原文字符上限，超出部分保持原文 */
export const MAX_TRANSLATE_CHARS = 40000

/** 可以整体放进一段的行内元素，翻译后按占位克隆 */
const INLINE = new Set([
  "a", "abbr", "b", "bdi", "bdo", "big", "cite", "data", "del", "dfn", "em", "font", "i", "ins", "label", "mark", "q", "s",
  "small", "span", "strike", "strong", "sub", "sup", "time", "tt", "u",
])
/** 不翻译、原样保留的行内元素 */
const ATOMIC = new Set([
  "br", "wbr", "img", "picture", "svg", "math", "canvas", "video", "audio", "iframe", "object", "input", "select", "textarea",
  "code", "kbd", "samp", "var",
])
/** 原样保留但内容对模型可见（作为上下文），模型输出中的内容忽略 */
const CODE = new Set(["code", "kbd", "samp", "var"])
/** 不可见或不含正文的元素，切段时跳过 */
const SKIP = new Set(["script", "style", "template", "head", "title", "meta", "link"])

const LETTER = /\p{L}/u

export interface Unit {
  /** 原文节点：同一父元素下连续的一组兄弟节点 */
  nodes: Node[]
  /** 插在原文节点前的定位注释，切换原文/译文时以它为锚点 */
  anchor: Comment
  /** 父元素是否保留空白（pre、pre-wrap 等），决定换行是否有意义 */
  pre: boolean
  source: string
  lead: string
  trail: string
  groups: Element[]
  atoms: Element[]
  /** 当前写在 DOM 中的译文节点；null 表示显示原文 */
  shown: Node[] | null
  shownText: string | null
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

function isHidden(el: Element) {
  if (el.hasAttribute("hidden")) return true
  const view = el.ownerDocument.defaultView
  return !!view && view.getComputedStyle(el).display === "none"
}

/** 行内元素里只含行内或原样保留的元素时，整体作为段的一部分；否则当作容器继续向下切段。 */
function isInlineRun(el: Element) {
  const name = el.localName
  if (ATOMIC.has(name)) return true
  if (!INLINE.has(name)) return false
  for (const d of el.querySelectorAll("*")) {
    const n = d.localName
    if (!INLINE.has(n) && !ATOMIC.has(n)) return false
  }
  return true
}

function serialize(node: Node, u: Unit): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node as Text).data
    return esc(u.pre ? t : t.replace(/\s+/g, " "))
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ""
  const el = node as Element
  const name = el.localName
  if (ATOMIC.has(name)) {
    const i = u.atoms.push(el) - 1
    const text = CODE.has(name) ? (el.textContent ?? "").replace(/\s+/g, " ").trim() : ""
    return text ? `<c${i}>${esc(text)}</c${i}>` : `<x${i}/>`
  }
  if (!INLINE.has(name)) return ""
  const i = u.groups.push(el) - 1
  return `<g${i}>${[...el.childNodes].map((c) => serialize(c, u)).join("")}</g${i}>`
}

function makeUnit(run: Node[]): Unit | null {
  while (run.length && run[0].nodeType === Node.TEXT_NODE && !(run[0] as Text).data.trim()) run.shift()
  while (run.length && run.at(-1)!.nodeType === Node.TEXT_NODE && !(run.at(-1) as Text).data.trim()) run.pop()
  if (!run.length) return null
  // 只有代码、图片等原样保留内容的段不需要翻译
  const letters = run.some(function has(n: Node): boolean {
    if (n.nodeType === Node.TEXT_NODE) return LETTER.test((n as Text).data)
    if (n.nodeType !== Node.ELEMENT_NODE || ATOMIC.has((n as Element).localName)) return false
    return [...n.childNodes].some(has)
  })
  if (!letters) return null
  const parent = run[0].parentElement!
  const view = parent.ownerDocument.defaultView
  const u: Unit = {
    nodes: [...run],
    anchor: parent.ownerDocument.createComment("translate"),
    pre: !!view && view.getComputedStyle(parent).whiteSpace.startsWith("pre"),
    source: "",
    lead: "",
    trail: "",
    groups: [],
    atoms: [],
    shown: null,
    shownText: null,
  }
  const raw = run.map((n) => serialize(n, u)).join("")
  const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/)!
  u.lead = u.pre ? unesc(m[1]) : ""
  u.trail = u.pre ? unesc(m[3]) : ""
  u.source = m[2]
  parent.insertBefore(u.anchor, run[0])
  return u
}

/** 把文档正文切成可翻译的段，按文档顺序返回。 */
export function segment(doc: Document): Unit[] {
  const units: Unit[] = []
  const walk = (container: Element) => {
    let run: Node[] = []
    const flush = () => {
      const u = makeUnit(run)
      if (u) units.push(u)
      run = []
    }
    for (const child of [...container.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        run.push(child)
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue
      const el = child as Element
      if (SKIP.has(el.localName) || isHidden(el)) {
        flush()
      } else if (isInlineRun(el)) {
        run.push(el)
      } else {
        flush()
        walk(el)
      }
    }
    flush()
  }
  if (doc.body) walk(doc.body)
  return units
}

/** 按占位把译文还原为 DOM 节点；模型漏掉的图片等原样保留元素补在段尾，避免内容丢失。 */
function rebuild(u: Unit, text: string): Node[] {
  const doc = u.anchor.ownerDocument
  const root = doc.createDocumentFragment()
  const stack: { el: Node; key: string | null }[] = [{ el: root, key: null }]
  const used = new Set<number>()
  let inCode: string | null = null
  let last = 0
  const top = () => stack.at(-1)!.el
  const pushText = (s: string) => {
    if (s && !inCode) top().appendChild(doc.createTextNode(unesc(s)))
  }
  const pushAtom = (i: number) => {
    const atom = u.atoms[i]
    if (!atom || used.has(i)) return
    used.add(i)
    top().appendChild(atom.cloneNode(true))
  }
  if (u.lead) root.appendChild(doc.createTextNode(u.lead))
  for (const m of text.matchAll(/<(\/?)([gcx])(\d+)\s*(\/?)>/g)) {
    pushText(text.slice(last, m.index))
    last = m.index + m[0].length
    const [, close, kind, num, self] = m
    const i = Number(num)
    const key = kind + i
    if (kind === "c") {
      if (close) {
        if (inCode === key) inCode = null
      } else if (!inCode) {
        pushAtom(i)
        if (!self) inCode = key
      }
    } else if (inCode) {
      continue
    } else if (kind === "x") {
      pushAtom(i)
    } else if (!close) {
      const g = u.groups[i]
      if (!g) continue
      const el = g.cloneNode(false)
      top().appendChild(el)
      stack.push({ el, key })
    } else {
      const at = stack.findLastIndex((s) => s.key === key)
      if (at > 0) stack.length = at
    }
  }
  pushText(text.slice(last))
  u.atoms.forEach((a, i) => {
    if (!used.has(i) && a.localName !== "br" && a.localName !== "wbr") root.appendChild(a.cloneNode(true))
  })
  if (u.trail) root.appendChild(doc.createTextNode(u.trail))
  return [...root.childNodes]
}

function restore(u: Unit) {
  if (!u.shown) return
  const parent = u.anchor.parentNode
  for (const n of u.shown) n.parentNode?.removeChild(n)
  // 原文节点按原顺序插回锚点之后
  const ref = u.anchor.nextSibling
  for (const n of u.nodes) parent?.insertBefore(n, ref)
  u.shown = null
  u.shownText = null
}

/** 让 DOM 与目标状态一致：show 为 true 时有译文的段显示译文，其余段显示原文。 */
export function applyTranslation(units: Unit[], texts: readonly (string | undefined)[], show: boolean) {
  units.forEach((u, i) => {
    const want = show ? (texts[i] ?? null) : null
    if (want === u.shownText) return
    restore(u)
    if (want === null) return
    const nodes = rebuild(u, want)
    const parent = u.anchor.parentNode
    for (const n of u.nodes) n.parentNode?.removeChild(n)
    const ref = u.anchor.nextSibling
    for (const n of nodes) parent?.insertBefore(n, ref)
    u.shown = nodes
    u.shownText = want
  })
}
