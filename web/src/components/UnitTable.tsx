import { Link } from 'react-router'
import type { GameType, SortOrder, UnitSeason } from '../api/types'
import { dec, pct } from '../format'
import { GLOSSARY } from '../glossary'
import { gameTypeSearch } from '../hooks/useGameType'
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

const COLUMNS: Column[] = [
  { key: 'gp', label: 'GP', description: GLOSSARY.unitGp, value: (u) => u.gp, render: (u) => u.gp },
  {
    key: 'toi',
    label: 'TOI',
    description: GLOSSARY.unitToi,
    value: (u) => u.toi_5v5_seconds,
    render: (u) => Math.round(u.toi_5v5_seconds / 60),
  },
  { key: 'cf', label: 'CF%', description: GLOSSARY.unitCf, value: (u) => u.cf_pct_5v5, render: (u) => pct(u.cf_pct_5v5) },
  { key: 'xgf', label: 'xGF%', description: GLOSSARY.unitXgf, value: (u) => u.xgf_pct_5v5, render: (u) => pct(u.xgf_pct_5v5) },
  {
    key: 'goals',
    label: 'GF–GA',
    description: GLOSSARY.unitGoals,
    // sort by goal differential
    value: (u) => u.gf_5v5 - u.ga_5v5,
    render: (u) => `${u.gf_5v5}–${u.ga_5v5}`,
  },
  {
    key: 'xgf60',
    label: 'xGF/60',
    description: GLOSSARY.unitXgfPer60,
    value: (u) => u.xgf_per60_5v5,
    render: (u) => dec(u.xgf_per60_5v5),
  },
  {
    key: 'xga60',
    label: 'xGA/60',
    description: GLOSSARY.unitXgaPer60,
    // lower is better, so the first click shows the stingiest units
    firstOrder: 'asc',
    value: (u) => u.xga_per60_5v5,
    render: (u) => dec(u.xga_per60_5v5),
  },
]

interface UnitTableProps {
  units: UnitSeason[]
  gameType: GameType
  /** on a player page, show only his linemates, not himself */
  hidePlayerId?: number
  emptyText: string
}

export default function UnitTable({ units, gameType, hidePlayerId, emptyText }: UnitTableProps) {
  const sort = useSort<string>('toi')
  if (units.length === 0) return <p className="px-5 pb-5 text-sm text-slate-500">{emptyText}</p>

  const active = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[1]
  const rows = sortRows(units, active.value, sort.order)

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2.5 pl-5 pr-4 font-medium">{hidePlayerId ? 'With' : 'Players'}</th>
            {COLUMNS.map((c) => (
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
          {rows.map((u) => (
            <tr key={u.unit_key} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
              <td className="py-2 pl-5 pr-4">
                {u.players
                  .filter((p) => p.player_id !== hidePlayerId)
                  .map((p, i) => (
                    <span key={p.player_id} className="whitespace-nowrap">
                      {i > 0 && <span className="px-1.5 text-slate-300">·</span>}
                      <Link
                        to={{ pathname: `/players/${p.player_id}`, search: gameTypeSearch(gameType) }}
                        className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
                      >
                        {p.player_name}
                      </Link>
                    </span>
                  ))}
              </td>
              {COLUMNS.map((c) => (
                <td
                  key={c.key}
                  className={`py-2 pr-5 text-right tabular-nums text-slate-700 ${c.key === active.key ? 'bg-sky-50/60' : ''}`}
                >
                  {c.render(u)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
