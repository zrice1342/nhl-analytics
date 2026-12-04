import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { GameType, GoalieSeason } from '../api/types'
import { dec, pct, signed, svPct } from '../format'
import { GLOSSARY } from '../glossary'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'
import { useSort } from '../hooks/useSort'
import { sortRows } from '../sort'
import Card from './Card'
import GameTypeToggle from './GameTypeToggle'
import SortableTh from './SortableTh'
import TeamLinks from './TeamLinks'

type SortKey = keyof GoalieSeason

interface Column {
  label: string
  sort: SortKey
  description?: string
  /** true when a smaller number is better (GAA): first click sorts ascending */
  lowerIsBetter?: boolean
  render: (g: GoalieSeason) => string | number
}

const COLUMNS: Column[] = [
  { label: 'GP', sort: 'gp', render: (g) => g.gp },
  { label: 'GS', sort: 'starts', description: GLOSSARY.starts, render: (g) => g.starts },
  { label: 'W', sort: 'wins', render: (g) => g.wins },
  { label: 'L', sort: 'losses', lowerIsBetter: true, render: (g) => g.losses },
  { label: 'OTL', sort: 'ot_losses', description: GLOSSARY.otLosses, render: (g) => g.ot_losses },
  { label: 'SA', sort: 'shots_against', description: GLOSSARY.shotsOnGoal, render: (g) => g.shots_against },
  { label: 'SV%', sort: 'save_pct', description: GLOSSARY.savePct, render: (g) => svPct(g.save_pct) },
  { label: 'GAA', sort: 'gaa', lowerIsBetter: true, description: GLOSSARY.gaa, render: (g) => dec(g.gaa) },
  { label: 'xGA', sort: 'xga', description: GLOSSARY.xgaFaced, render: (g) => dec(g.xga, 1) },
  { label: 'GSAx', sort: 'gsax', description: GLOSSARY.gsax, render: (g) => signed(g.gsax) },
  { label: 'GSAx/60', sort: 'gsax_per60', description: GLOSSARY.gsaxPer60, render: (g) => signed(g.gsax_per60, 2) },
  { label: 'xGA/60', sort: 'xga_per60', description: GLOSSARY.xgaPer60Goalie, render: (g) => dec(g.xga_per60) },
  { label: '5v5 SV%', sort: 'save_pct_5v5', description: GLOSSARY.savePct5v5, render: (g) => svPct(g.save_pct_5v5) },
  { label: 'PK SV%', sort: 'save_pct_pk', description: GLOSSARY.savePctPk, render: (g) => svPct(g.save_pct_pk) },
  { label: 'HD SV%', sort: 'save_pct_high', description: GLOSSARY.savePctHigh, render: (g) => svPct(g.save_pct_high) },
  { label: 'QS%', sort: 'quality_start_pct', description: GLOSSARY.qualityStarts, render: (g) => pct(g.quality_start_pct) },
  { label: 'RBS', sort: 'really_bad_starts', lowerIsBetter: true, description: GLOSSARY.reallyBadStarts, render: (g) => g.really_bad_starts },
]

// a full season is 82 games and a playoff run at most 28, so the useful cut-offs differ
const MIN_GP_OPTIONS: Record<GameType, number[]> = { 2: [1, 10, 25, 40], 3: [1, 5, 10] }
const DEFAULT_MIN_GP: Record<GameType, number> = { 2: 25, 3: 5 }

export default function GoalieLeaderboard() {
  const [gameType, setGameType] = useGameType()
  const sort = useSort<SortKey>('gsax')
  // null = the default for the current game type, so switching type picks a sensible cut-off
  const [minGpChoice, setMinGpChoice] = useState<number | null>(null)
  const minGp = minGpChoice ?? DEFAULT_MIN_GP[gameType]

  const { data, error, isPending } = useQuery({
    queryKey: ['leaderboard', 'goalies', gameType],
    queryFn: ({ signal }) => getJson<GoalieSeason[]>('/leaderboards/goalies', { game_type: gameType }, signal),
    placeholderData: keepPreviousData,
  })

  function changeGameType(next: GameType) {
    setMinGpChoice(null)
    setGameType(next)
  }

  // ~100 goalies: filter and sort in the browser, no extra requests
  const eligible = data ? data.filter((g) => g.gp >= minGp) : []
  const rows = sortRows(eligible, (g) => g[sort.key] as number | string | null, sort.order)

  return (
    <Card flush>
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 p-4">
        <GameTypeToggle value={gameType} onChange={changeGameType} />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Min GP
          <select
            value={minGp}
            onChange={(e) => setMinGpChoice(Number(e.target.value))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
          >
            {MIN_GP_OPTIONS[gameType].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {data && <span className="text-sm text-slate-500">{rows.length} goalies</span>}
      </div>

      {error && <p className="p-4 text-red-600">Failed to load: {error.message}</p>}
      {isPending && !error && <p className="p-4 text-slate-500">Loading goalies…</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pl-4 pr-3 font-medium">#</th>
                <th className="sticky left-0 z-10 bg-slate-50 py-2.5 pr-4 font-medium">Goalie</th>
                {COLUMNS.map((c) => (
                  <SortableTh
                    key={c.label}
                    label={c.label}
                    description={c.description}
                    active={c.sort === sort.key}
                    order={sort.order}
                    onClick={() => sort.toggle(c.sort, c.lowerIsBetter ? 'asc' : 'desc')}
                    className="pr-4"
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((g, i) => (
                <tr key={g.player_id} className="group border-b border-slate-100 last:border-0">
                  <td className="py-2 pl-4 pr-3 tabular-nums text-slate-400 group-hover:bg-slate-50">{i + 1}</td>
                  <td className="sticky left-0 whitespace-nowrap bg-white py-2 pr-4 group-hover:bg-slate-50">
                    <Link
                      to={{ pathname: `/players/${g.player_id}`, search: gameTypeSearch(gameType) }}
                      className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
                    >
                      {g.player_name}
                    </Link>
                    <TeamLinks teams={g.teams} className="ml-1.5 text-xs text-slate-400" />
                  </td>
                  {COLUMNS.map((c) => (
                    <td
                      key={c.label}
                      className={`py-2 pr-4 text-right tabular-nums group-hover:bg-slate-50 ${
                        c.sort === sort.key ? 'bg-sky-50/60 font-semibold text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {c.render(g)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
