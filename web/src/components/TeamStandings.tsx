import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { TeamSeason } from '../api/types'
import { dec, pct, signed } from '../format'
import { scopeParams, useScope, useScopeSearch } from '../hooks/useScope'
import { useSort } from '../hooks/useSort'
import { sortRows } from '../sort'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import ScopeControls from './ScopeControls'
import SortableTh from './SortableTh'
import TeamLogo from './TeamLogo'

type SortKey = keyof TeamSeason

interface Column {
  label: string
  sort: SortKey
  description?: string
  /** true when a smaller number is better (GA, xGA/60): first click sorts ascending */
  lowerIsBetter?: boolean
  render: (t: TeamSeason) => string | number
}

const COLUMNS: Column[] = [
  { label: 'GP', sort: 'gp', render: (t) => t.gp },
  { label: 'W', sort: 'wins', render: (t) => t.wins },
  { label: 'L', sort: 'losses', lowerIsBetter: true, render: (t) => t.losses },
  { label: 'OTL', sort: 'ot_losses', description: GLOSSARY.otLosses, render: (t) => t.ot_losses },
  { label: 'PTS', sort: 'points', render: (t) => t.points },
  { label: 'P%', sort: 'point_pct', description: GLOSSARY.pointPct, render: (t) => dec(t.point_pct, 3) },
  { label: 'GF', sort: 'goals_for', description: GLOSSARY.goalsFor, render: (t) => t.goals_for },
  { label: 'GA', sort: 'goals_against', lowerIsBetter: true, description: GLOSSARY.goalsAgainst, render: (t) => t.goals_against },
  { label: 'DIFF', sort: 'goal_diff', description: GLOSSARY.goalDiff, render: (t) => signed(t.goal_diff, 0) },
  {
    label: 'PP%',
    sort: 'pp_pct',
    description:
      GLOSSARY.ppPct,
    render: (t) => pct(t.pp_pct),
  },
  {
    label: 'PK%',
    sort: 'pk_pct',
    description: GLOSSARY.pkPct,
    render: (t) => pct(t.pk_pct),
  },
  {
    label: 'CF%',
    sort: 'cf_pct_5v5',
    description: GLOSSARY.teamCf,
    render: (t) => pct(t.cf_pct_5v5),
  },
  {
    label: 'xGF%',
    sort: 'xgf_pct_5v5',
    description: GLOSSARY.teamXgf,
    render: (t) => pct(t.xgf_pct_5v5),
  },
  {
    label: 'Adj xGF%',
    sort: 'sva_xgf_pct_5v5',
    description: GLOSSARY.svaXgf,
    render: (t) => pct(t.sva_xgf_pct_5v5),
  },
  {
    label: 'GF%',
    sort: 'gf_pct_5v5',
    description: GLOSSARY.teamGf,
    render: (t) => pct(t.gf_pct_5v5),
  },
  {
    label: 'PDO',
    sort: 'pdo_5v5',
    description: GLOSSARY.pdo,
    render: (t) => (t.pdo_5v5 === null ? '–' : (t.pdo_5v5 * 100).toFixed(1)),
  },
  { label: 'GSAx', sort: 'gsax', description: GLOSSARY.teamGsax, render: (t) => signed(t.gsax) },
]

export default function TeamStandings() {
  const { scope } = useScope()
  const search = useScopeSearch()
  const sort = useSort<SortKey>('points')

  const { data, error, isPending } = useQuery({
    queryKey: ['leaderboard', 'teams', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamSeason[]>('/leaderboards/teams', scopeParams(scope), signal),
    placeholderData: keepPreviousData,
  })

  // 32 rows: sorting in the browser is instant and needs no extra request.
  // The API's order (points, P%, goal diff) breaks ties; Array.sort is stable, so ties keep it.
  const rows = data ? sortRows(data, (t) => t[sort.key] as number | string | null, sort.order) : []

  return (
    <Card flush>
      <div className="border-b border-slate-200 p-4">
        <ScopeControls />
      </div>

      {error && <p className="p-4 text-red-600">Failed to load: {error.message}</p>}
      {isPending && !error && <p className="p-4 text-slate-500">Loading teams…</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pl-4 pr-3 font-medium">#</th>
                <th className="sticky left-0 z-10 bg-slate-50 py-2.5 pr-4 font-medium">Team</th>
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
              {rows.map((t, i) => (
                <tr key={t.team_id} className="group border-b border-slate-100 last:border-0">
                  <td className="py-2 pl-4 pr-3 tabular-nums text-slate-400 group-hover:bg-slate-50">{i + 1}</td>
                  <td className="sticky left-0 whitespace-nowrap bg-white py-2 pr-4 group-hover:bg-slate-50">
                    <TeamLogo abbrev={t.abbrev} className="mr-2 h-6 w-6 align-middle" />
                    <Link
                      to={{ pathname: `/teams/${t.team_id}`, search }}
                      className="align-middle font-medium text-slate-900 hover:text-sky-700 hover:underline"
                    >
                      {t.team_name}
                    </Link>
                    <span className="ml-1.5 text-xs text-slate-400">{t.abbrev}</span>
                  </td>
                  {COLUMNS.map((c) => (
                    <td
                      key={c.label}
                      className={`py-2 pr-4 text-right tabular-nums group-hover:bg-slate-50 ${
                        c.sort === sort.key ? 'bg-sky-50/60 font-semibold text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {c.render(t)}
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
