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
const POSITIVE = '#1b64be'
const NEGATIVE = '#ec4647'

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

  const row = (item: BreakdownItem, isTotal = false) => {
    const v = item.value
    const width = v === null ? 0 : (Math.abs(v) / scale) * 50
    return (
      <li
        key={item.label}
        className={`grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm ${
          isTotal ? 'mt-2 border-t border-slate-200 pt-3 font-semibold text-slate-900' : 'text-slate-600'
        }`}
      >
        <span className="truncate">
          {item.description ? <Tooltip text={item.description}>{item.label}</Tooltip> : item.label}
        </span>
        <div className="relative h-3">
          <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" aria-hidden />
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
        </div>
        <span className="text-right tabular-nums">
          <span className={isTotal ? '' : 'text-slate-900'}>{v === null ? '–' : signed(v, item.digits ?? digits)}</span>
          {item.note && <span className="ml-1.5 text-xs font-normal text-slate-400">{item.note}</span>}
        </span>
      </li>
    )
  }

  return (
    <ul className="space-y-2">
      {items.map((i) => row(i))}
      {row(total, true)}
    </ul>
  )
}
