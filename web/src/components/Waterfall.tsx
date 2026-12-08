import type { ReactNode } from 'react'
import { signed } from '../format'
import { BETTER, WORSE } from '../colors'
import Tooltip from './Tooltip'

export interface WaterfallStep {
  label: string
  /** points this step adds (or takes away, negative) */
  value: number
  description?: string
  /** the part of value that is luck (same sign, at most value): drawn striped */
  luck?: number
  /** extra detail under the label's tooltip text, e.g. a split the bar doesn't show */
  detail?: string
  /** a plain-English reading of this bar for the label's tooltip, in place of description */
  explain?: string
}

export interface WaterfallTotal {
  label: ReactNode
  value: number
  digits?: number
  /** the label's tooltip */
  explain?: string
}

const TOTAL = '#334155'

/** the running total before each step */
function runningBases(start: number, steps: WaterfallStep[]): number[] {
  return steps.map((_, i) => start + steps.slice(0, i).reduce((sum, s) => sum + s.value, 0))
}

/** Totals are bars, so the axis always starts at 0 (or below, if a total is negative). */
function axis(values: number[]) {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const step = niceStep((max - min) / 4)
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(Number(t.toFixed(6)))
  return { lo, hi, ticks }
}

/** the smallest of 1, 2, 5 or 10 times a power of ten that is at least rough */
function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-9)))
  const unit = rough / power
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power
}

const stripes = (color: string) => `repeating-linear-gradient(135deg, ${color} 0 4px, ${color}55 4px 7px)`

// label column, then the track; values sit beside their bars inside the track
const GRID = 'grid grid-cols-[minmax(0,7.25rem)_minmax(0,1fr)] gap-2 sm:gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]'
// room on the right of the track for the value beside the longest bar ("+14.4 pts")
const TRACK = 'mr-16 sm:mr-20'

/**
 * A horizontal waterfall: a starting total, steps that add or take away, and the final
 * total, on one points axis from 0. Thin connectors carry the running total from bar to
 * bar; each value sits just past the end of its bar. An optional dashed marker shows a
 * reference value across every row, labelled at the top.
 */
export default function Waterfall({
  start,
  steps,
  end,
  marker,
  digits = 1,
  unit = '',
}: {
  start: WaterfallTotal
  steps: WaterfallStep[]
  end: WaterfallTotal
  marker?: { label: string; value: number; description?: string; note?: string }
  digits?: number
  /** after each step's value, e.g. " pts" (totals stay bare) */
  unit?: string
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

  /** a bar from..to, its value just past the end it grows towards */
  const bar = (from: number, to: number, fill: ReactNode, value: string) => {
    const a = Math.min(from, to)
    const b = Math.max(from, to)
    return (
      <>
        <div
          className="absolute inset-y-0 overflow-hidden rounded-sm"
          style={{ left: `${x(a)}%`, width: `${Math.max(((b - a) / span) * 100, 0.4)}%` }}
        >
          {fill}
        </div>
        <span
          className="absolute top-1/2 z-10 mx-0.5 -translate-y-1/2 whitespace-nowrap rounded bg-white/85 px-1 text-[13px] font-semibold tabular-nums text-slate-900"
          style={to >= from ? { left: `${x(b)}%` } : { right: `${100 - x(a)}%` }}
        >
          {value}
        </span>
      </>
    )
  }

  /** the line carrying the running total down from the row above */
  const connector = (at: number) => (
    <div className="absolute bottom-full h-[0.875rem] w-px bg-slate-300" style={{ left: `${x(at)}%` }} aria-hidden />
  )

  const solid = (color: string) => <div className="h-full w-full" style={{ background: color }} />

  const totalLabel = (t: WaterfallTotal) => (t.explain ? <Tooltip text={t.explain}>{t.label}</Tooltip> : t.label)

  const row = (key: string, label: ReactNode, track: ReactNode, total = false) => (
    <li key={key} className={`${GRID} items-center text-[13px] sm:text-sm ${total ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
      {/* labels wrap rather than truncate: on a phone "Finishing: teammates" takes 2 lines */}
      <span className="leading-tight">{label}</span>
      <div className={TRACK}>
        <div className="relative h-3.5">
          {lo < 0 && <div className="absolute inset-y-0 w-px bg-slate-300" style={{ left: `${x(0)}%` }} aria-hidden />}
          {track}
          {markerLine}
        </div>
      </div>
    </li>
  )

  return (
    <div>
      <ul className="space-y-2">
        {marker && (
          <li className={GRID}>
            <span />
            <div className={TRACK}>
              <div className="relative h-4 text-[11px] font-medium text-slate-600">
                <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(marker.value)}%` }}>
                  {marker.description ? <Tooltip text={marker.description}>{marker.label}</Tooltip> : marker.label}{' '}
                  <span className="tabular-nums">{marker.value.toFixed(digits)}</span>
                </span>
              </div>
            </div>
          </li>
        )}
        {row('start', totalLabel(start), bar(0, start.value, solid(TOTAL), start.value.toFixed(start.digits ?? digits)), true)}
        {steps.map((s, i) => {
          const color = s.value >= 0 ? BETTER : WORSE
          const text = [s.explain ?? s.description, s.detail].filter(Boolean).join(' ')
          // the repeatable part solid, from the running total; the luck beyond it striped
          const luckShare = s.value === 0 ? 0 : Math.min(Math.abs((s.luck ?? 0) / s.value), 1)
          const fill =
            luckShare === 0 ? (
              solid(color)
            ) : (
              <div className={`flex h-full w-full ${s.value < 0 ? 'flex-row-reverse' : ''}`}>
                <div style={{ width: `${(1 - luckShare) * 100}%`, background: color }} />
                <div style={{ width: `${luckShare * 100}%`, background: stripes(color) }} />
              </div>
            )
          return row(
            s.label,
            text ? <Tooltip text={text}>{s.label}</Tooltip> : s.label,
            <>
              {connector(bases[i])}
              {bar(bases[i], bases[i] + s.value, fill, `${signed(s.value, digits)}${unit}`)}
            </>,
          )
        })}
        <li className="border-t border-slate-200" aria-hidden />
        {row('end', totalLabel(end), bar(0, end.value, solid(TOTAL), end.value.toFixed(end.digits ?? digits)), true)}
        <li className={GRID} aria-hidden>
          <span />
          <div className={TRACK}>
            <div className="relative h-4 text-[11px] tabular-nums text-slate-400">
              {ticks.map((t) => (
                <span key={t} className="absolute -translate-x-1/2" style={{ left: `${x(t)}%` }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        </li>
      </ul>
      {marker?.note && (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <span className="inline-block w-5 border-t-2 border-dashed border-slate-500" aria-hidden />
          <span>{marker.note}</span>
        </p>
      )}
    </div>
  )
}
