// How a What Changed event draws as one row of a strip: a "before" dot, a "now" dot and
// the bar between them on the metric's axis, with the change written out on the right.
// Used by the This Week page, the team page's strip and the player's "Lately" card.
import type { ChangeEvent } from './api/types'
import { BETTER, WORSE } from './colors'
import { niceAxis } from './chartAxis'
import { toi } from './format'

export const NEUTRAL_INK = '#0f172a'

export interface RowValues {
  from: number
  to: number
  fromLabel: string
  toLabel: string
  delta: string
  color: string
}

export interface StripScale {
  lo: number
  hi: number
  ticks: number[]
  fmt: (v: number) => string
  label: string
}

const sign = (v: number, text: string) => (Math.abs(v) < 1e-9 ? text : `${v > 0 ? '+' : '−'}${text}`)
const pct = (v: number) => `${Math.round(v * 100)}%`

/** what each metric's axis shows, and its default range for a row drawn on its own */
const METRIC: Record<string, { label: string; fmt: (v: number) => string; lo: number; hi: number }> = {
  toi5: { label: '5v5 TOI / game', fmt: toi, lo: 600, hi: 1320 },
  pp_share: { label: 'Share of team PP time', fmt: pct, lo: 0, hi: 0.8 },
  xgf_pct: { label: 'xGF%', fmt: pct, lo: 0.3, hi: 0.7 },
  xgf60: { label: 'xGF / 60', fmt: (v) => v.toFixed(1), lo: 1.5, hi: 3.5 },
  xga60: { label: 'xGA / 60', fmt: (v) => v.toFixed(1), lo: 1.5, hi: 3.5 },
  finishing: { label: 'Goals, last 10', fmt: (v) => String(v), lo: 0, hi: 6 },
  gsax10: { label: 'GSAx, last 10', fmt: (v) => (v > 0 ? `+${v}` : String(v).replace('-', '−')), lo: -15, hi: 15 },
  starter_share: { label: 'Share of starts', fmt: pct, lo: 0, hi: 1 },
}

/** whether this event can be drawn as a before/after row */
export const hasRow = (e: ChangeEvent) => e.metric in METRIC && e.after !== null && (e.before !== null || e.metric === 'gsax10')

/** the row's two dots, their labels, the change and its colour (blue better, red worse) */
export function rowValues(e: ChangeEvent): RowValues {
  const before = e.before ?? 0
  const after = e.after ?? 0
  const tone =
    e.change_type === 'role' || e.direction.startsWith('share')
      ? NEUTRAL_INK // more or less ice time isn't good or bad in itself
      : ['better', 'hot', 'gsax_up'].includes(e.direction)
        ? BETTER
        : WORSE
  switch (e.metric) {
    case 'toi5':
      return { from: before, to: after, fromLabel: toi(before), toLabel: toi(after), delta: sign(after - before, toi(Math.abs(after - before))), color: tone }
    case 'pp_share':
    case 'xgf_pct':
    case 'starter_share': {
      const d = Math.round((after - before) * 100)
      return { from: before, to: after, fromLabel: pct(before), toLabel: pct(after), delta: sign(d, `${Math.abs(d)} pts`), color: tone }
    }
    case 'xgf60':
    case 'xga60':
      return { from: before, to: after, fromLabel: before.toFixed(2), toLabel: after.toFixed(2), delta: sign(after - before, Math.abs(after - before).toFixed(2)), color: tone }
    case 'finishing':
      // the hollow dot is expected goals, the solid one actual goals
      return { from: before, to: after, fromLabel: `${before.toFixed(1)} xG`, toLabel: `${after.toFixed(0)} G`, delta: sign(after - before, Math.abs(after - before).toFixed(1)), color: tone }
    case 'gsax10':
      return { from: 0, to: after, fromLabel: '', toLabel: sign(after, Math.abs(after).toFixed(1)), delta: sign(after, Math.abs(after).toFixed(1)), color: tone }
    default:
      return { from: before, to: after, fromLabel: String(before), toLabel: String(after), delta: '', color: tone }
  }
}

/** one axis for a strip of rows of the same metric, fitted to their values */
export function stripScale(metric: string, events: ChangeEvent[]): StripScale {
  const m = METRIC[metric]
  const values = events.filter(hasRow).flatMap((e) => {
    const r = rowValues(e)
    return [r.from, r.to]
  })
  if (values.length === 0) return { lo: m.lo, hi: m.hi, ticks: [m.lo, m.hi], fmt: m.fmt, label: m.label }
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (metric === 'gsax10') {
    // around 0 both ways
    max = Math.max(Math.abs(min), Math.abs(max), 5)
    min = -max
  } else if (metric === 'finishing') {
    min = 0
  }
  const pad = (max - min) * 0.08 || 1
  const axis = niceAxis(metric === 'finishing' ? 0 : min - pad, max + pad, 5)
  return { lo: axis.domain[0], hi: axis.domain[1], ticks: axis.ticks, fmt: m.fmt, label: m.label }
}

/** a row drawn on its own (mixed lists): the metric's usual range, widened to fit */
export function soloScale(e: ChangeEvent): StripScale {
  const m = METRIC[e.metric]
  const r = rowValues(e)
  return { lo: Math.min(m.lo, r.from, r.to), hi: Math.max(m.hi, r.from, r.to), ticks: [], fmt: m.fmt, label: m.label }
}

/** "Top 3%": how rare the swing is, for changes measured against past swings */
export function topPct(e: ChangeEvent): number | null {
  if (e.rarity_pct === null || !['role', 'play', 'finishing', 'goalie'].includes(e.change_type)) return null
  return Math.max(1, Math.ceil(100 - e.rarity_pct))
}
