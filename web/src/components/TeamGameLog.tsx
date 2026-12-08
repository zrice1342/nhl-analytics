import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { Scope, SortOrder, TeamGame } from '../api/types'
import { share, shareValue } from '../format'
import { GLOSSARY } from '../glossary'
import { scopeParams, useScopeSearch } from '../hooks/useScope'
import { useSort } from '../hooks/useSort'
import { resultRank, sortRows, type SortValue } from '../sort'
import Card from './Card'
import SortableTh from './SortableTh'
import TeamLogo from './TeamLogo'

interface Column {
  key: string
  label: string
  description?: string
  align?: 'left' | 'right'
  firstOrder?: SortOrder
  value: (g: TeamGame) => SortValue
  render: (g: TeamGame, search: string) => ReactNode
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
    render: (g, search) => (
      <>
        <span className="text-slate-400">{g.is_home ? 'vs' : '@'}</span>{' '}
        <TeamLogo abbrev={g.opponent_abbrev} className="mx-0.5 h-5 w-5 align-middle" />{' '}
        <Link
          to={{ pathname: `/teams/${g.opponent_team_id}`, search }}
          className="text-slate-900 hover:text-sky-700 hover:underline"
        >
          {g.opponent_abbrev}
        </Link>
      </>
    ),
  },
  {
    key: 'result',
    label: 'Result',
    align: 'left',
    // wins first, then by margin
    value: (g) => resultRank(g.result) * 100 + (g.goals_for - g.goals_against),
    render: (g) => (
      <span className="tabular-nums">
        <span className={g.result === 'W' ? 'font-semibold text-slate-900' : 'text-slate-500'}>
          {g.result === 'OTL' ? 'L' : g.result}
        </span>{' '}
        <span className="text-slate-700">
          {g.goals_for}–{g.goals_against}
        </span>
        {g.last_period_type !== 'REG' && <span className="ml-1 text-xs text-slate-400">{g.last_period_type}</span>}
      </span>
    ),
  },
  {
    key: 'shots',
    label: 'SF–SA',
    description: GLOSSARY.shotsForAgainst,
    // sort by shot differential
    value: (g) => g.shots_for - g.shots_against,
    render: (g) => `${g.shots_for}–${g.shots_against}`,
  },
  {
    key: 'pp',
    label: 'PP',
    description: GLOSSARY.powerPlays,
    value: (g) => g.pp_goals * 100 + g.pp_opportunities,
    render: (g) => `${g.pp_goals}/${g.pp_opportunities}`,
  },
  {
    key: 'cf',
    label: 'CF%',
    description: GLOSSARY.teamGameCf,
    value: (g) => shareValue(g.cf_5v5, g.ca_5v5),
    render: (g) => share(g.cf_5v5, g.ca_5v5),
  },
  {
    key: 'xgf',
    label: 'xGF%',
    description: GLOSSARY.teamGameXgf,
    value: (g) => shareValue(g.xgf_5v5, g.xga_5v5),
    render: (g) => share(g.xgf_5v5, g.xga_5v5),
  },
]

export default function TeamGameLog({ teamId, scope }: { teamId: number; scope: Scope }) {
  const search = useScopeSearch()
  const sort = useSort<string>('date', 'desc')
  const { data: games, error, isPending } = useQuery({
    queryKey: ['team', teamId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamGame[]>(`/teams/${teamId}/games`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load games: {error.message}</p>
  if (isPending) return <Card title="Game log"><p className="text-sm text-slate-500">Loading games…</p></Card>
  if (games.length === 0) return null

  const active = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0]
  const rows = sortRows(games, active.value, sort.order)

  return (
    <Card flush title="Game log" subtitle={`${games.length} games · final scores include overtime and shootouts · click a column to sort`}>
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
                    {c.render(g, search)}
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
