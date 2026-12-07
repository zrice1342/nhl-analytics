import { BETTER, WORSE } from '../colors'
import { signed } from '../format'
import Tooltip from './Tooltip'

export interface BreakdownItem {
  label: string
  value: number | null
  description?: string
  /** small grey context after the value, e.g. "3rd of 32" */
  note?: string | null
  /** decimals for this row (default: the component's digits) */
  digits?: number
}

// the diverging pair used across the app: blue = helped, red = hurt
const POSITIVE = BETTER
const NEGATIVE = WORSE

/**
 * Parts that add up to a total, as bars either side of zero. Every bar shares one scale,
 * so lengths compare across rows; the signed number is always printed.
 */
export default function Breakdown({
  items,
  total,
  digits = 1,
}: {
  items: BreakdownItem[]
  total: BreakdownItem
  digits?: number
}) {
  const scale = Math.max(...[...items, total].map((i) => Math.abs(i.value ?? 0)), 1e-9)

  // label column, then the track; each value (and its rank in grey) sits beside its bar
  const grid = 'grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]'
  // room either side of the track for the labels beside the longest bars
  const track = 'mx-16 sm:mx-20'

  const row = (item: BreakdownItem, isTotal = false) => {
    const v = item.value
    const width = v === null ? 0 : (Math.abs(v) / scale) * 50
    const label = (
      <span className="whitespace-nowrap px-1.5 tabular-nums">
        <span className="text-slate-900">{v === null ? '–' : signed(v, item.digits ?? digits)}</span>
        {item.note && <span className="ml-1 text-xs font-normal text-slate-400">{item.note}</span>}
      </span>
    )
    return (
      <li
        key={item.label}
        className={`${grid} text-sm ${isTotal ? 'mt-2 border-t border-slate-200 pt-3 font-semibold text-slate-900' : 'text-slate-600'}`}
      >
        <span className="leading-tight">
          {item.description ? <Tooltip text={item.description}>{item.label}</Tooltip> : item.label}
        </span>
        <div className={track}>
          <div className="relative h-3">
            <div className="absolute -inset-y-1 left-1/2 w-px bg-slate-400" aria-hidden />
            {v !== null && v !== 0 && (
              <div
                className="absolute inset-y-0 rounded-sm"
                style={{
                  width: `${width}%`,
                  left: v > 0 ? '50%' : `${50 - width}%`,
                  backgroundColor: v > 0 ? POSITIVE : NEGATIVE,
                  opacity: isTotal ? 1 : 0.85,
                }}
              />
            )}
            <span
              className="absolute top-1/2 -translate-y-1/2"
              style={v !== null && v < 0 ? { right: `${50 + width}%` } : { left: `${50 + width}%` }}
            >
              {label}
            </span>
          </div>
        </div>
      </li>
    )
  }

  return (
    <ul className="space-y-2">
      {items.map((i) => row(i))}
      {row(total, true)}
      <li className={grid} aria-hidden>
        <span />
        <div className={track}>
          <div className="relative h-4 text-[11px] text-slate-400">
            <span className="absolute left-1/2 -translate-x-1/2">0</span>
          </div>
        </div>
      </li>
    </ul>
  )
}
