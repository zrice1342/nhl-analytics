import type { ReactNode } from 'react'
import { signed } from '../format'
import Tooltip from './Tooltip'

export interface WaterfallStep {
  label: string
  /** points this step adds (or takes away, negative) */
  value: number
  description?: string
  /** striped: a step that is mostly luck */
  hatched?: boolean
  /** extra detail under the label's tooltip text, e.g. a split the bar doesn't show */
  detail?: string
}

// the app's diverging pair (as in Breakdown): blue = added, red = cost
const POSITIVE = '#1b64be'
const NEGATIVE = '#ec4647'
const TOTAL = '#334155'

/** the running total before each step */
function runningBases(start: number, steps: WaterfallStep[]): number[] {
  return steps.map((_, i) => start + steps.slice(0, i).reduce((sum, s) => sum + s.value, 0))
}

/**
 * The axis zooms in on where the totals are, so the steps aren't slivers beside two long
 * total bars: it starts at 0 only when the values go that low. Ticks are printed under
 * the chart, so a total bar starting mid-axis still reads correctly.
 */
function axis(values: number[]) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = niceStep((max - Math.min(min, max - 1)) / 3)
  // a margin of ~60% of the range on the left keeps the total bars visibly long
  const lo = Math.max(0, Math.floor((min - 0.6 * (max - min)) / step) * step)
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(t)
  return { lo: Math.min(lo, min), hi, ticks }
}

/** the smallest of 1, 2, 5 or 10 times a power of ten that is at least rough */
function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-9)))
  const unit = rough / power
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power
}

const stripes = (color: string) =>
  `repeating-linear-gradient(135deg, ${color} 0 4px, ${color}55 4px 7px)`

/**
 * A horizontal waterfall: a starting total, steps that add or take away, and the final
 * total, on one shared points axis (labels left, bars middle, values right, like the
 * team page's goal-differential chart). An optional dashed marker shows a reference
 * value across every row.
 */
export default function Waterfall({
  start,
  steps,
  end,
  marker,
  digits = 1,
}: {
  start: { label: ReactNode; value: number }
  steps: WaterfallStep[]
  end: { label: ReactNode; value: number }
  marker?: { label: string; value: number; description?: string }
  digits?: number
}) {
  const bases = runningBases(start.value, steps)
  const { lo, hi, ticks } = axis([start.value, end.value, ...steps.map((s, i) => bases[i] + s.value), ...(marker ? [marker.value] : [])])
  const span = hi - lo || 1
  const x = (v: number) => ((v - lo) / span) * 100

  const markerLine = marker && (
    <div
      className="pointer-events-none absolute inset-y-[-0.3rem] border-l-2 border-dashed border-slate-500"
      style={{ left: `${x(marker.value)}%` }}
      aria-hidden
    />
  )

  const bar = (from: number, to: number, background: string) => (
    <div
      className="absolute inset-y-0 rounded-sm"
      style={{ left: `${x(Math.min(from, to))}%`, width: `${Math.max(((Math.abs(to - from)) / span) * 100, 0.4)}%`, background }}
    />
  )

  const row = (key: string, label: ReactNode, track: ReactNode, value: ReactNode, total = false) => (
    <li
      key={key}
      className={`grid grid-cols-[minmax(0,7.25rem)_minmax(0,1fr)_3rem] items-center gap-2 text-[13px] sm:gap-3 sm:text-sm sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_4rem] ${
        total ? 'font-semibold text-slate-900' : 'text-slate-600'
      }`}
    >
      {/* labels wrap rather than truncate: on a phone "Finishing: teammates" takes 2 lines */}
      <span className="leading-tight">{label}</span>
      <div className="relative h-3.5">
        {/* zero line, when zero is on the axis */}
        {lo < 0 && <div className="absolute inset-y-0 w-px bg-slate-300" style={{ left: `${x(0)}%` }} aria-hidden />}
        {track}
        {markerLine}
      </div>
      <span className="text-right tabular-nums text-slate-900">{value}</span>
    </li>
  )

  return (
    <div>
      <ul className="space-y-2">
        {row('start', start.label, bar(lo, start.value, TOTAL), start.value.toFixed(digits), true)}
        {steps.map((s, i) => {
          const color = s.value >= 0 ? POSITIVE : NEGATIVE
          const text = [s.description, s.detail].filter(Boolean).join(' ')
          return row(
            s.label,
            text ? <Tooltip text={text}>{s.label}</Tooltip> : s.label,
            bar(bases[i], bases[i] + s.value, s.hatched ? stripes(color) : color),
            signed(s.value, digits),
          )
        })}
        <li className="border-t border-slate-200" aria-hidden />
        {row('end', end.label, bar(lo, end.value, TOTAL), end.value.toFixed(digits), true)}
        <li className="grid grid-cols-[minmax(0,7.25rem)_minmax(0,1fr)_3rem] gap-2 sm:gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_4rem]" aria-hidden>
          <span />
          <div className="relative h-4 text-[11px] tabular-nums text-slate-400">
            {ticks.map((t) => (
              <span key={t} className="absolute -translate-x-1/2" style={{ left: `${x(t)}%` }}>
                {t}
              </span>
            ))}
          </div>
        </li>
      </ul>
      {marker && (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span className="inline-block w-5 border-t-2 border-dashed border-slate-500" aria-hidden />
          <span>
            {marker.description ? <Tooltip text={marker.description}>{marker.label}</Tooltip> : marker.label}
          </span>
          <span className="font-semibold tabular-nums text-slate-700">{marker.value.toFixed(digits)}</span>
        </p>
      )}
    </div>
  )
}
