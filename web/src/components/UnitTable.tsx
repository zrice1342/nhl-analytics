import { Link } from 'react-router'
import type { SortOrder, UnitSeason } from '../api/types'
import { unitPlayersKey } from '../changes'
import { dec, pct } from '../format'
import { GLOSSARY } from '../glossary'
import { useScopeSearch } from '../hooks/useScope'
import { useSort } from '../hooks/useSort'
import { sortRows, type SortValue } from '../sort'
import SortableTh from './SortableTh'

interface Column {
  key: string
  label: string
  description?: string
  firstOrder?: SortOrder
  value: (u: UnitSeason) => SortValue
  render: (u: UnitSeason) => string | number
}

const GP: Column = { key: 'gp', label: 'GP', description: GLOSSARY.unitGp, value: (u) => u.gp, render: (u) => u.gp }
const TOI: Column = {
  key: 'toi',
  label: 'TOI',
  description: GLOSSARY.unitToi,
  value: (u) => u.toi_seconds,
  render: (u) => Math.round(u.toi_seconds / 60),
}

// 5v5 lines and pairs: shares tell you who controls play
const EVEN_STRENGTH: Column[] = [
  GP,
  TOI,
  { key: 'cf', label: 'CF%', description: GLOSSARY.unitCf, value: (u) => u.cf_pct, render: (u) => pct(u.cf_pct) },
  { key: 'xgf', label: 'xGF%', description: GLOSSARY.unitXgf, value: (u) => u.xgf_pct, render: (u) => pct(u.xgf_pct) },
  {
    key: 'goals',
    label: 'GF–GA',
    description: GLOSSARY.unitGoals,
    value: (u) => u.gf - u.ga,
    render: (u) => `${u.gf}–${u.ga}`,
  },
  { key: 'xgf60', label: 'xGF/60', description: GLOSSARY.unitXgfPer60, value: (u) => u.xgf_per60, render: (u) => dec(u.xgf_per60) },
  {
    key: 'xga60',
    label: 'xGA/60',
    description: GLOSSARY.unitXgaPer60,
    firstOrder: 'asc', // lower is better
    value: (u) => u.xga_per60,
    render: (u) => dec(u.xga_per60),
  },
]

// on a power play the share is always lopsided; what matters is how much it creates
const POWER_PLAY: Column[] = [
  GP,
  TOI,
  { key: 'gf', label: 'GF', description: GLOSSARY.ppUnitGoals, value: (u) => u.gf, render: (u) => u.gf },
  { key: 'gf60', label: 'GF/60', description: GLOSSARY.ppUnitGoalsPer60, value: (u) => u.gf_per60, render: (u) => dec(u.gf_per60) },
  { key: 'xgf60', label: 'xGF/60', description: GLOSSARY.ppUnitXgfPer60, value: (u) => u.xgf_per60, render: (u) => dec(u.xgf_per60) },
]

// on a penalty kill, what matters is how little it allows
const PENALTY_KILL: Column[] = [
  GP,
  TOI,
  { key: 'ga', label: 'GA', description: GLOSSARY.pkUnitGoals, firstOrder: 'asc', value: (u) => u.ga, render: (u) => u.ga },
  {
    key: 'ga60',
    label: 'GA/60',
    description: GLOSSARY.pkUnitGoalsPer60,
    firstOrder: 'asc',
    value: (u) => u.ga_per60,
    render: (u) => dec(u.ga_per60),
  },
  {
    key: 'xga60',
    label: 'xGA/60',
    description: GLOSSARY.pkUnitXgaPer60,
    firstOrder: 'asc',
    value: (u) => u.xga_per60,
    render: (u) => dec(u.xga_per60),
  },
]

/**
 * "18% better" / "12% worse" than the league-average unit. Positive always means good:
 * more chances created on the power play, fewer allowed on the penalty kill.
 */
function vsLeague(variant: 'pp' | 'pk', leagueRate: number): Column {
  const value = (u: UnitSeason) => {
    const rate = variant === 'pp' ? u.xgf_per60 : u.xga_per60
    if (rate === null) return null
    return variant === 'pp' ? rate / leagueRate - 1 : 1 - rate / leagueRate
  }
  return {
    key: 'vs',
    label: 'vs league',
    description: variant === 'pp' ? GLOSSARY.vsLeaguePp : GLOSSARY.vsLeaguePk,
    value,
    render: (u) => {
      const r = value(u)
      if (r === null) return '–'
      const p = Math.round(Math.abs(r) * 100)
      return p === 0 ? 'average' : `${p}% ${r > 0 ? 'better' : 'worse'}`
    },
  }
}

const COLUMNS_BY_VARIANT = { '5v5': EVEN_STRENGTH, pp: POWER_PLAY, pk: PENALTY_KILL }

interface UnitTableProps {
  units: UnitSeason[]
  variant?: keyof typeof COLUMNS_BY_VARIANT
  /** league-average xGF/60 (pp) or xGA/60 (pk): adds a "vs league" column */
  leagueRate?: number
  /** on a player page, show only his linemates, not himself */
  hidePlayerId?: number
  /** lines announced as new in the This Week feed: unitPlayersKey -> the change's id */
  newUnits?: Map<string, string>
  emptyText: string
}

export default function UnitTable({ units, variant = '5v5', leagueRate, hidePlayerId, newUnits, emptyText }: UnitTableProps) {
  const search = useScopeSearch()
  const sort = useSort<string>('toi')
  const columns =
    variant !== '5v5' && leagueRate ? [...COLUMNS_BY_VARIANT[variant], vsLeague(variant, leagueRate)] : COLUMNS_BY_VARIANT[variant]
  if (units.length === 0) return <p className="px-5 pb-5 text-sm text-slate-500">{emptyText}</p>

  const active = columns.find((c) => c.key === sort.key) ?? TOI
  const rows = sortRows(units, active.value, sort.order)

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2.5 pl-5 pr-4 font-medium">{hidePlayerId ? 'With' : 'Players'}</th>
            {columns.map((c) => (
              <SortableTh
                key={c.key}
                label={c.label}
                description={c.description}
                active={c.key === active.key}
                order={sort.order}
                onClick={() => sort.toggle(c.key, c.firstOrder)}
                className="pr-5"
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => {
            const newEvent = newUnits?.get(unitPlayersKey(u.players.map((p) => p.player_id)))
            return (
              <tr key={u.unit_key} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className="py-2 pl-5 pr-4">
                  {newEvent && (
                    <Link
                      to={`/events/${newEvent}`}
                      title="A new top line in the last 5 games: see the change"
                      className="mr-2 rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100"
                    >
                      New
                    </Link>
                  )}
                  {u.players
                    .filter((p) => p.player_id !== hidePlayerId)
                    .map((p, i) => (
                      <span key={p.player_id} className="whitespace-nowrap">
                        {i > 0 && <span className="px-1.5 text-slate-300">·</span>}
                        <Link
                          to={{ pathname: `/players/${p.player_id}`, search }}
                          className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
                        >
                          {p.player_name}
                        </Link>
                        {(variant !== '5v5') && p.position === 'D' && <span className="ml-1 text-xs text-slate-400">D</span>}
                      </span>
                    ))}
                </td>
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`py-2 pr-5 text-right tabular-nums text-slate-700 ${c.key === active.key ? 'bg-sky-50/60' : ''}`}
                  >
                    {c.render(u)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
