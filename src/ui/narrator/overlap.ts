/**
 * Does the mentor's bubble sit on something the player is reading or clicking?
 * The Narrator asks this once, for every screen: it looks at where text and controls really are
 * on the page, so no screen needs to declare a "keep clear" zone.
 */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
  /** A button, link or field (a tap lands on it), as opposed to a run of text */
  control?: boolean
}

/** Boxes smaller than this are not content (screen-reader-only text is clipped to 1px) */
const MIN_SIDE = 4

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** True when any content box overlaps the bubble box (ignoring slivers) */
export function coversContent(bubble: Box, content: Iterable<Box>): boolean {
  for (const c of content) {
    if (c.right - c.left < MIN_SIDE || c.bottom - c.top < MIN_SIDE) continue
    if (boxesOverlap(bubble, c)) return true
  }
  return false
}

const CONTROLS = 'button, a[href], input, select, textarea, [role="slider"], [role="switch"], [role="radio"]'

/**
 * Every visible text run and control on the page, as boxes, except what lives inside `exclude`
 * (the mentor itself). Pictures and the 3D canvas are scenery, not content.
 */
export function* pageContent(exclude: Element | null): Generator<Box> {
  if (typeof document === 'undefined') return
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT
      if (exclude && exclude.contains(node)) return NodeFilter.FILTER_REJECT
      const parent = node.parentElement
      if (!parent || parent.closest('script, style, noscript')) return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })
  const range = document.createRange()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    range.selectNodeContents(node)
    for (const r of Array.from(range.getClientRects())) yield { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  }
  for (const el of Array.from(document.querySelectorAll(CONTROLS))) {
    if (exclude && exclude.contains(el)) continue
    const r = el.getBoundingClientRect()
    yield { left: r.left, top: r.top, right: r.right, bottom: r.bottom, control: true }
  }
}

export type Corner = 'bl' | 'br' | 'tr' | 'tl'

/**
 * Where a small icon can sit without covering anything: the first free corner of the window, in
 * the order bottom-left, bottom-right, top-right, top-left. Bottom-left when every corner is busy.
 */
export function quietCorner(content: Box[], view: { width: number; height: number }, size: number, margin = 8): Corner {
  const { width: w, height: h } = view
  const spots: [Corner, Box][] = [
    ['bl', { left: margin, top: h - margin - size, right: margin + size, bottom: h - margin }],
    ['br', { left: w - margin - size, top: h - margin - size, right: w - margin, bottom: h - margin }],
    ['tr', { left: w - margin - size, top: margin, right: w - margin, bottom: margin + size }],
    ['tl', { left: margin, top: margin, right: margin + size, bottom: margin + size }],
  ]
  for (const [corner, box] of spots) if (!coversContent(box, content)) return corner
  return 'bl'
}

/** A free place for a small icon, as the icon's top-left pixel position in the window */
export interface Spot {
  left: number
  top: number
}

/**
 * Phones: where the folded icon can sit with the least on top of it. Corners first (bottom-right,
 * bottom-left, top-right, top-left: a thumb reaches the bottom ones), then a walk up the right and
 * the left edge. Takes the first spot with nothing under it; when every spot is busy, the one with
 * the fewest text runs and controls under it (never nothing at all).
 */
export function quietSpot(content: Box[], view: { width: number; height: number }, size: number, margin = 6): Spot {
  const { width: w, height: h } = view
  const right = Math.max(margin, w - margin - size)
  const bottom = Math.max(margin, h - margin - size)
  const candidates: Spot[] = [
    { left: right, top: bottom },
    { left: margin, top: bottom },
    { left: right, top: margin },
    { left: margin, top: margin },
  ]
  const step = Math.max(8, Math.round(size / 2))
  for (let top = bottom - step; top > margin; top -= step) candidates.push({ left: right, top })
  for (let top = bottom - step; top > margin; top -= step) candidates.push({ left: margin, top })
  let best = candidates[0]
  let bestCost = Infinity
  for (const c of candidates) {
    const box = { left: c.left, top: c.top, right: c.left + size, bottom: c.top + size }
    let cost = 0
    for (const b of content) {
      if (b.right - b.left < MIN_SIDE || b.bottom - b.top < MIN_SIDE) continue
      if (!boxesOverlap(box, b)) continue
      const w = Math.min(box.right, b.right) - Math.max(box.left, b.left)
      const h = Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top)
      cost += w * h * (b.control ? 4 : 1)
    }
    if (cost === 0) return c
    if (cost < bestCost) {
      best = c
      bestCost = cost
    }
  }
  return best
}
