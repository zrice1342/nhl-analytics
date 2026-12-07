import { usePlotArea, useXAxisScale, useYAxisScale } from 'recharts'

export interface LabelPoint {
  key: string | number
  x: number
  y: number
  label: string
  /** always labelled (the extremes), placed before the rest */
  priority?: boolean
}

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

const FONT = 11
const CHAR_W = 6.4 // average width of an 11px uppercase-ish label
const DOT_R = 7

/**
 * Point labels for a scatter chart (render inside the chart), placed so they don't
 * overlap: each label tries above, below, right and left of its point, skipping spots
 * that hit another label, a point or a corner label. Priority points (the extremes) go
 * first and are always labelled; any other label that still collides is dropped, and
 * its point keeps its hover tooltip. Corner labels sit 12px inside the plot area.
 */
export default function ScatterLabels({
  points,
  corners,
}: {
  points: LabelPoint[]
  corners?: { topLeft?: string; topRight?: string; bottomLeft?: string; bottomRight?: string }
}) {
  const xScale = useXAxisScale()
  const yScale = useYAxisScale()
  const plot = usePlotArea()
  if (!xScale || !yScale || !plot) return null

  const inset = 12
  const placed: Box[] = []
  const cornerText: { x: number; y: number; anchor: 'start' | 'end'; text: string }[] = []
  const corner = (text: string | undefined, right: boolean, bottom: boolean) => {
    if (!text) return
    const w = text.length * CHAR_W
    const x = right ? plot.x + plot.width - inset : plot.x + inset
    const y = bottom ? plot.y + plot.height - inset : plot.y + inset + FONT
    cornerText.push({ x, y, anchor: right ? 'end' : 'start', text })
    placed.push({ x0: right ? x - w : x, y0: y - FONT, x1: right ? x : x + w, y1: y + 2 })
  }
  corner(corners?.topLeft, false, false)
  corner(corners?.topRight, true, false)
  corner(corners?.bottomLeft, false, true)
  corner(corners?.bottomRight, true, true)

  const px = points.map((p) => ({ ...p, cx: Number(xScale(p.x)), cy: Number(yScale(p.y)) }))
  const dots: Box[] = px.map((p) => ({ x0: p.cx - DOT_R, y0: p.cy - DOT_R, x1: p.cx + DOT_R, y1: p.cy + DOT_R }))
  const inside = (b: Box) => b.x0 >= plot.x && b.x1 <= plot.x + plot.width && b.y0 >= plot.y && b.y1 <= plot.y + plot.height

  const labels: { key: LabelPoint['key']; x: number; y: number; anchor: 'start' | 'middle' | 'end'; text: string }[] = []
  const order = [...px].sort((a, b) => Number(Boolean(b.priority)) - Number(Boolean(a.priority)))
  for (const p of order) {
    const w = p.label.length * CHAR_W
    const spots = [
      { x: p.cx, y: p.cy - DOT_R - 2, anchor: 'middle' as const, box: { x0: p.cx - w / 2, y0: p.cy - DOT_R - 2 - FONT, x1: p.cx + w / 2, y1: p.cy - DOT_R - 2 } },
      { x: p.cx, y: p.cy + DOT_R + FONT, anchor: 'middle' as const, box: { x0: p.cx - w / 2, y0: p.cy + DOT_R, x1: p.cx + w / 2, y1: p.cy + DOT_R + FONT + 1 } },
      { x: p.cx + DOT_R + 2, y: p.cy + FONT / 2 - 1, anchor: 'start' as const, box: { x0: p.cx + DOT_R + 2, y0: p.cy - FONT / 2, x1: p.cx + DOT_R + 2 + w, y1: p.cy + FONT / 2 } },
      { x: p.cx - DOT_R - 2, y: p.cy + FONT / 2 - 1, anchor: 'end' as const, box: { x0: p.cx - DOT_R - 2 - w, y0: p.cy - FONT / 2, x1: p.cx - DOT_R - 2, y1: p.cy + FONT / 2 } },
    ]
    const others = dots.filter((_, i) => px[i].key !== p.key)
    const free = spots.find((s) => inside(s.box) && !placed.some((b) => overlaps(b, s.box)) && !others.some((d) => overlaps(d, s.box)))
    const spot = free ?? (p.priority ? spots[0] : undefined)
    if (!spot) continue
    placed.push(spot.box)
    labels.push({ key: p.key, x: spot.x, y: spot.y, anchor: spot.anchor, text: p.label })
  }

  return (
    <g pointerEvents="none">
      {cornerText.map((c) => (
        <text key={c.text} x={c.x} y={c.y} textAnchor={c.anchor} fontSize={12} fontWeight={500} fill="#94a3b8">
          {c.text}
        </text>
      ))}
      {labels.map((l) => (
        <text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor} fontSize={FONT} fill="#334155">
          {l.text}
        </text>
      ))}
    </g>
  )
}
