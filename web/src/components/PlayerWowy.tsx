import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { Scope, SortOrder, Wowy } from '../api/types'
import { pct, toi } from '../format'
import { GLOSSARY } from '../glossary'
import { scopeParams, useScopeSearch } from '../hooks/useScope'
import { useSort } from '../hooks/useSort'
import { sortRows, type SortValue } from '../sort'
import Card from './Card'
import SortableTh from './SortableTh'

/** xGF% apart with a small coloured change from "together": blue = better apart, red = worse apart */
function Apart({ value, together, seconds }: { value: number | null; together: number | null; seconds: number }) {
  if (value === null || seconds < 60 * 30) return <span className="text-slate-400">–</span>
  const diff = together === null ? null : value - together
  return (
    <>
      {pct(value)}
      {diff !== null && (
        <span className={`ml-1.5 text-xs ${diff >= 0 ? 'text-sky-700' : 'text-red-600'}`}>
          {diff >= 0 ? '+' : '−'}
          {Math.abs(diff * 100).toFixed(1)}
        </span>
      )}
    </>
  )
}

interface Column {
  key: string
  label: string
  description?: string
  align?: 'left' | 'right'
  firstOrder?: SortOrder
  value: (w: Wowy) => SortValue
  render: (w: Wowy, search: string) => ReactNode
}

// headers name the player ("C. McDavid without") so it's clear whose numbers each column holds
const columns = (name: string): Column[] => [
  {
    key: 'name',
    label: 'Teammate',
    align: 'left',
    firstOrder: 'asc',
    value: (w) => w.teammate_name,
    render: (w, search) => (
      <>
        <Link
          to={{ pathname: `/players/${w.teammate_id}`, search }}
          className="font-medium text-slate-900 hover:text-sky-700 hover:underline"
        >
          {w.teammate_name}
        </Link>
        <span className="ml-1.5 text-xs text-slate-400">{w.teammate_position}</span>
      </>
    ),
  },
  { key: 'toi', label: 'TOI together', value: (w) => w.toi_together_seconds, render: (w) => toi(w.toi_together_seconds) },
  {
    key: 'together',
    label: 'xGF% together',
    description: GLOSSARY.wowyTogether,
    value: (w) => w.xgf_pct_together,
    render: (w) => <span className="font-semibold text-slate-900">{pct(w.xgf_pct_together)}</span>,
  },
  {
    key: 'me',
    label: `${name} without them`,
    description: GLOSSARY.wowyPlayerApart,
    value: (w) => w.xgf_pct_player_apart,
    render: (w) => <Apart value={w.xgf_pct_player_apart} together={w.xgf_pct_together} seconds={w.player_apart_seconds} />,
  },
  {
    key: 'them',
    label: `Teammate without ${name}`,
    description: GLOSSARY.wowyTeammateApart,
    value: (w) => w.xgf_pct_teammate_apart,
    render: (w) => <Apart value={w.xgf_pct_teammate_apart} together={w.xgf_pct_together} seconds={w.teammate_apart_seconds} />,
  },
]

export default function PlayerWowy({
  playerId,
  playerName,
  scope,
}: {
  playerId: number
  playerName: string
  scope: Scope
}) {
  const search = useScopeSearch()
  const COLUMNS = columns(playerName)
  const sort = useSort<string>('toi')
  const { data, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'wowy', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<Wowy[]>(`/players/${playerId}/wowy`, scopeParams(scope), signal),
  })
  const title = 'With or without you'

  if (error) return <p className="text-red-600">Failed to load: {error.message}</p>
  if (isPending) return <Card title={title}><p className="text-sm text-slate-500">Loading…</p></Card>
  if (data.length === 0) {
    return (
      <Card title={title}>
        <p className="text-sm text-slate-500">No teammates with enough 5-on-5 time together.</p>
      </Card>
    )
  }

  const active = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[1]
  const rows = sortRows(data, active.value, sort.order)

  return (
    <Card
      flush
      title={title}
      subtitle={`5-on-5 xGF% (share of expected goals) with each teammate, and for each of them on their own shifts. Small numbers are the change from playing together. Red under "Teammate without ${playerName}" means that teammate does worse without him.`}
    >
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
            {rows.map((w) => (
              <tr key={w.teammate_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                {COLUMNS.map((c, i) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap py-2 tabular-nums ${i === 0 ? 'pl-5 pr-4' : 'pr-5'} ${
                      c.align === 'left' ? 'text-left' : 'text-right text-slate-700'
                    } ${c.key === active.key ? 'bg-sky-50/60' : ''}`}
                  >
                    {c.render(w, search)}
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
