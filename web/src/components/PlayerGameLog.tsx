import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { PlayerGame, Scope, SortOrder } from '../api/types'
import { share, shareValue, toi } from '../format'
import { GLOSSARY } from '../glossary'
import { useSort } from '../hooks/useSort'
import { resultRank, sortRows, type SortValue } from '../sort'
import Card from './Card'
import SortableTh from './SortableTh'
import { scopeParams } from '../hooks/useScope'
import TeamLogo from './TeamLogo'

interface Column {
  key: string
  label: string
  description?: string
  align?: 'left' | 'right'
  /** direction of the first click: text and dates read best A→Z / oldest first */
  firstOrder?: SortOrder
  value: (g: PlayerGame) => SortValue
  render: (g: PlayerGame) => ReactNode
}

const COLUMNS: Column[] = [
  {
    key: 'date',
    label: 'Date',
    align: 'left',
    firstOrder: 'desc',
    value: (g) => g.game_date,
    render: (g) => <span className="tabular-nums text-slate-500">{g.game_date}</span>,
  },
  {
    key: 'opp',
    label: 'Opp',
    align: 'left',
    firstOrder: 'asc',
    value: (g) => g.opponent_abbrev,
    render: (g) => (
      <>
        <span className="text-slate-400">{g.is_home ? 'vs' : '@'}</span>{' '}
        <TeamLogo abbrev={g.opponent_abbrev} className="mx-0.5 h-5 w-5 align-middle" /> {g.opponent_abbrev}
      </>
    ),
  },
  {
    key: 'result',
    label: 'Result',
    align: 'left',
    value: (g) => resultRank(g.team_result),
    render: (g) => (
      <span className={g.team_result === 'W' ? 'font-semibold text-slate-900' : 'text-slate-500'}>{g.team_result}</span>
    ),
  },
  { key: 'g', label: 'G', value: (g) => g.goals, render: (g) => g.goals },
  { key: 'a', label: 'A', value: (g) => g.assists, render: (g) => g.assists },
  { key: 'p', label: 'P', value: (g) => g.points, render: (g) => g.points },
  { key: 'sog', label: 'SOG', description: GLOSSARY.shotsOnGoal, value: (g) => g.shots_on_goal, render: (g) => g.shots_on_goal },
  { key: 'toi', label: 'TOI', description: GLOSSARY.gameToi, value: (g) => g.toi_seconds, render: (g) => toi(g.toi_seconds) },
  {
    key: 'cf',
    label: 'CF%',
    description: GLOSSARY.gameCf,
    value: (g) => shareValue(g.cf_5v5, g.ca_5v5),
    render: (g) => share(g.cf_5v5, g.ca_5v5),
  },
  {
    key: 'xgf',
    label: 'xGF%',
    description: GLOSSARY.gameXgf,
    value: (g) => shareValue(g.xgf_5v5, g.xga_5v5),
    render: (g) => share(g.xgf_5v5, g.xga_5v5),
  },
]

export default function PlayerGameLog({ playerId, scope }: { playerId: number; scope: Scope }) {
  const sort = useSort<string>('date', 'desc')
  const { data: games, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load games: {error.message}</p>
  if (isPending) return <Card title="Game log"><p className="text-sm text-slate-500">Loading games…</p></Card>
  if (games.length === 0) {
    return (
      <Card title="Game log">
        <p className="text-sm text-slate-500">{scope.gameType === 3 ? 'No playoff games.' : 'No games.'}</p>
      </Card>
    )
  }

  const active = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0]
  const rows = sortRows(games, active.value, sort.order)

  return (
    <Card flush title="Game log" subtitle={`${games.length} games · on-ice stats are 5-on-5; – means no NHL shift data · click a column to sort`}>
      <div className="max-h-[32rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500">
              {COLUMNS.map((c, i) => (
                <SortableTh
                  key={c.key}
                  label={c.label}
                  description={c.description}
                  align={c.align}
                  active={c.key === active.key}
                  order={sort.order}
                  onClick={() => sort.toggle(c.key, c.firstOrder)}
                  className={i === 0 ? 'pl-5 pr-4' : 'pr-5'}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.game_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                {COLUMNS.map((c, i) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap py-2 tabular-nums ${i === 0 ? 'pl-5 pr-4' : 'pr-5'} ${
                      c.align === 'left' ? 'text-left' : 'text-right text-slate-700'
                    } ${c.key === active.key ? 'bg-sky-50/60' : ''}`}
                  >
                    {c.render(g)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
