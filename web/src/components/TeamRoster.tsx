import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, SortOrder, TeamGoalie, TeamRoster as Roster, TeamSkater } from '../api/types'
import { dec, pct, signed, svPct, toi } from '../format'
import { GLOSSARY } from '../glossary'
import { scopeParams, useScopeSearch } from '../hooks/useScope'
import { useSort } from '../hooks/useSort'
import { sortRows, type SortValue } from '../sort'
import Card from './Card'
import SortableTh from './SortableTh'

interface Player {
  player_id: number
  full_name: string
}

interface Column<T> {
  key: string
  label: string
  description?: string
  align?: 'left' | 'right'
  /** direction of the first click: names read best A→Z, GAA lowest first */
  firstOrder?: SortOrder
  value: (row: T) => SortValue
  render: (row: T) => ReactNode
}

/** the name column, linking to the player page with the same regular season / playoffs choice */
function nameColumn<T extends Player>(search: string): Column<T> {
  return {
    key: 'name',
    label: 'Player',
    align: 'left',
    firstOrder: 'asc',
    value: (p) => p.full_name,
    render: (p) => (
      <Link
        to={{ pathname: `/players/${p.player_id}`, search }}
        className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
      >
        {p.full_name}
      </Link>
    ),
  }
}

const POSITION: Column<TeamSkater> = {
  key: 'pos',
  label: 'Pos',
  align: 'left',
  firstOrder: 'asc',
  value: (s) => s.position,
  render: (s) => <span className="text-slate-500">{s.position}</span>,
}

const toiPerGame = (s: TeamSkater) => s.toi_seconds / s.gp

const SKATER_STATS: Column<TeamSkater>[] = [
  { key: 'gp', label: 'GP', value: (s) => s.gp, render: (s) => s.gp },
  { key: 'g', label: 'G', value: (s) => s.goals, render: (s) => s.goals },
  { key: 'a', label: 'A', value: (s) => s.assists, render: (s) => s.assists },
  { key: 'p', label: 'P', value: (s) => s.points, render: (s) => s.points },
  { key: 'pm', label: '+/-', description: GLOSSARY.plusMinus, value: (s) => s.plus_minus, render: (s) => signed(s.plus_minus, 0) },
  { key: 'toi', label: 'TOI/GP', description: GLOSSARY.toiPerGame, value: toiPerGame, render: (s) => toi(toiPerGame(s)) },
  { key: 'xgf', label: 'xGF%', description: GLOSSARY.playerXgf, value: (s) => s.xgf_pct_5v5, render: (s) => pct(s.xgf_pct_5v5) },
]

const GOALIE_STATS: Column<TeamGoalie>[] = [
  { key: 'gp', label: 'GP', value: (g) => g.gp, render: (g) => g.gp },
  { key: 'gs', label: 'GS', description: GLOSSARY.starts, value: (g) => g.starts, render: (g) => g.starts },
  { key: 'w', label: 'W', value: (g) => g.wins, render: (g) => g.wins },
  { key: 'l', label: 'L', value: (g) => g.losses, render: (g) => g.losses },
  { key: 'otl', label: 'OTL', description: GLOSSARY.otLosses, value: (g) => g.ot_losses, render: (g) => g.ot_losses },
  { key: 'sv', label: 'SV%', description: GLOSSARY.savePct, value: (g) => g.save_pct, render: (g) => svPct(g.save_pct) },
  { key: 'gaa', label: 'GAA', description: GLOSSARY.gaa, firstOrder: 'asc', value: (g) => g.gaa, render: (g) => dec(g.gaa) },
  { key: 'gsax', label: 'GSAx', description: GLOSSARY.gsax, value: (g) => g.gsax, render: (g) => signed(g.gsax) },
]

function RosterTable<T extends Player>({
  title,
  subtitle,
  rows,
  columns,
  defaultSort,
}: {
  title: string
  subtitle: string
  rows: T[]
  columns: Column<T>[]
  defaultSort: string
}) {
  const sort = useSort<string>(defaultSort)
  if (rows.length === 0) return null

  const active = columns.find((c) => c.key === sort.key) ?? columns[0]
  const sorted = sortRows(rows, active.value, sort.order)
  const pad = (i: number) => (i === 0 ? 'pl-5 pr-4' : 'pr-5')

  return (
    <Card flush title={title} subtitle={subtitle}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500">
              {columns.map((c, i) => (
                <SortableTh
                  key={c.key}
                  label={c.label}
                  description={c.description}
                  align={c.align}
                  active={c.key === active.key}
                  order={sort.order}
                  onClick={() => sort.toggle(c.key, c.firstOrder)}
                  className={pad(i)}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.player_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                {columns.map((c, i) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap py-2 tabular-nums ${pad(i)} ${
                      c.align === 'left' ? 'text-left' : 'text-right text-slate-700'
                    } ${c.key === active.key ? 'bg-sky-50/60' : ''}`}
                  >
                    {c.render(row)}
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

/**
 * Everyone who played for the team, by position group. Totals are for games with this
 * team only, so a traded player shows just his part of the season here.
 */
export default function TeamRoster({ teamId, abbrev, scope }: { teamId: number; abbrev: string; scope: Scope }) {
  const search = useScopeSearch()
  const { data, error, isPending } = useQuery({
    queryKey: ['team', teamId, 'players', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<Roster>(`/teams/${teamId}/players`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load roster: {error.message}</p>
  if (isPending) return <Card title="Roster"><p className="text-sm text-slate-500">Loading…</p></Card>

  const subtitle = (n: number) => `${n} players · games with ${abbrev} only · click a column to sort`
  return (
    <>
      <RosterTable
        title="Forwards"
        subtitle={subtitle(data.forwards.length)}
        rows={data.forwards}
        columns={[nameColumn<TeamSkater>(search), POSITION, ...SKATER_STATS]}
        defaultSort="p"
      />
      <RosterTable
        title="Defence"
        subtitle={subtitle(data.defence.length)}
        rows={data.defence}
        columns={[nameColumn<TeamSkater>(search), ...SKATER_STATS]}
        defaultSort="p"
      />
      <RosterTable
        title="Goalies"
        subtitle={subtitle(data.goalies.length)}
        rows={data.goalies}
        columns={[nameColumn<TeamGoalie>(search), ...GOALIE_STATS]}
        defaultSort="gp"
      />
    </>
  )
}
