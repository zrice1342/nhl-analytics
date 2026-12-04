import type { PercentileStat } from '../api/types'
import { PERCENTILE_STATS, percentileColor } from '../percentileStats'
import Tooltip from './Tooltip'

/** one row per stat, grouped; the bar shows the percentile, the text shows the raw value */
export default function PercentileBars({ stats }: { stats: PercentileStat[] }) {
  const groups = new Map<string, PercentileStat[]>()
  for (const s of stats) {
    const info = PERCENTILE_STATS[s.stat]
    if (!info) continue
    groups.set(info.group, [...(groups.get(info.group) ?? []), s])
  }

  return (
    <div className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
      {[...groups].map(([group, rows]) => (
        <div key={group}>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{group}</h3>
          <ul className="space-y-2">
            {rows.map((s) => {
              const info = PERCENTILE_STATS[s.stat]
              const rank = s.percentile === null ? null : Math.round(s.percentile * 100)
              return (
                <li key={s.stat} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                  <div className="truncate text-slate-600">
                    <Tooltip text={info.description}>{info.label}</Tooltip>
                    <span className="ml-1.5 text-xs tabular-nums text-slate-400">
                      {s.value === null ? '–' : info.format(s.value)}
                    </span>
                  </div>
                  <div
                    className="h-2.5 rounded-full bg-slate-100"
                    role="meter"
                    aria-label={`${info.label} percentile`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={rank ?? undefined}
                  >
                    {rank !== null && (
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(rank, 2)}%`, backgroundColor: percentileColor(s.percentile!) }}
                      />
                    )}
                  </div>
                  <span className="text-right font-semibold tabular-nums text-slate-900">{rank ?? '–'}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
