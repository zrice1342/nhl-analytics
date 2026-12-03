import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { SkaterLeaderboardPage, SkaterSeason, SkaterSort, SortOrder } from '../api/types'
import { dec, pct, signedPct } from '../format'
import { useGameType } from '../hooks/useGameType'
import Card from './Card'
import GameTypeToggle from './GameTypeToggle'
import Tooltip from './Tooltip'

type Position = 'F' | 'D' | undefined

const PAGE_SIZE = 50

interface Column {
  label: string
  sort?: SkaterSort
  description?: string
  render: (row: SkaterSeason) => string | number
}

const COLUMNS: Column[] = [
  { label: 'GP', render: (r) => r.gp },
  { label: 'G', sort: 'goals', render: (r) => r.goals },
  { label: 'A', sort: 'assists', render: (r) => r.assists },
  { label: 'P', sort: 'points', render: (r) => r.points },
  {
    label: 'ixG',
    sort: 'ixg',
    description:
      "Individual expected goals: the summed xG of the player's own unblocked shots (all situations). Measures how many quality chances he generates.",
    render: (r) => dec(r.ixg, 1),
  },
  {
    label: 'G-xG',
    sort: 'goals_above_xg',
    description:
      'Goals minus ixG. Positive means he scored more than his chances predicted. Mostly noise over small samples; finishing skill takes seasons to show.',
    render: (r) => dec(r.goals_above_xg, 1),
  },
  {
    label: 'P/60',
    sort: 'points_per60',
    description: 'Points per 60 minutes of total ice time. Compares players fairly regardless of how much they play.',
    render: (r) => dec(r.points_per60),
  },
  {
    label: 'CF%',
    sort: 'cf_pct_5v5',
    description:
      "Corsi For %: his team's share of all 5v5 shot attempts (on goal, missed, blocked) while he's on the ice. A proxy for possession; 50% is even.",
    render: (r) => pct(r.cf_pct_5v5),
  },
  {
    label: 'xGF%',
    sort: 'xgf_pct_5v5',
    description:
      "Expected goals share at 5v5 while he's on the ice. Like CF% but weights each shot by its quality, so it measures how dangerous the chances are, not just how many.",
    render: (r) => pct(r.xgf_pct_5v5),
  },
  {
    label: 'xGF% rel',
    sort: 'xgf_pct_rel_5v5',
    description:
      "On-ice xGF% minus his team's xGF% with him off the ice (in games he played). Positive means his team is better with him out there. Removes most of the team-quality effect.",
    render: (r) => signedPct(r.xgf_pct_rel_5v5),
  },
]

export default function SkaterLeaderboard() {
  const [gameType, setGameType] = useGameType()
  const [position, setPosition] = useState<Position>(undefined)
  const [sort, setSort] = useState<SkaterSort>('points')
  const [order, setOrder] = useState<SortOrder>('desc')
  // the input keeps the raw text so it can be emptied while typing; the query uses the parsed number
  const [minToiInput, setMinToiInput] = useState('')
  const minToi = Math.max(0, Math.floor(Number(minToiInput) || 0))
  const [offset, setOffset] = useState(0)

  const { data, error, isPending, isFetching } = useQuery({
    queryKey: ['leaderboard', 'skaters', { gameType, position, sort, order, minToi, offset }],
    queryFn: ({ signal }) =>
      getJson<SkaterLeaderboardPage>(
        '/leaderboards/skaters',
        { game_type: gameType, position, sort, order, min_toi_5v5_minutes: minToi, limit: PAGE_SIZE, offset },
        signal,
      ),
    placeholderData: keepPreviousData,
  })

  // filter/sort changes reset to page 1 in the same event (no useEffect -> no stale-offset fetch)
  function handleSort(col: SkaterSort) {
    if (col === sort) {
      setOrder(order === 'desc' ? 'asc' : 'desc')
    } else {
      setSort(col)
      setOrder('desc')
    }
    setOffset(0)
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <GameTypeToggle
        value={gameType}
        onChange={(t) => {
          setGameType(t)
          setOffset(0)
        }}
      />
      <label className="flex items-center gap-2 text-slate-600">
        Position
        <select
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-900 focus:outline-2 focus:outline-sky-500"
          value={position ?? ''}
          onChange={(e) => {
            setPosition((e.target.value || undefined) as Position)
            setOffset(0)
          }}
        >
          <option value="">All</option>
          <option value="F">Forwards</option>
          <option value="D">Defense</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-slate-600">
        Min 5v5 TOI
        <input
          type="number"
          min={0}
          step={50}
          className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-900 tabular-nums focus:outline-2 focus:outline-sky-500"
          placeholder="0"
          value={minToiInput}
          onChange={(e) => {
            setMinToiInput(e.target.value)
            setOffset(0)
          }}
        />
        <span className="text-slate-400">min</span>
      </label>
      <span className={`text-slate-400 transition-opacity ${isFetching ? 'opacity-100' : 'opacity-0'}`}>
        Loading…
      </span>
    </div>
  )

  return (
    <Card flush>
      <div className="border-b border-slate-200 p-4">{controls}</div>

      {error && <p className="p-4 text-red-600">Failed to load: {error.message}</p>}
      {isPending && !error && <p className="p-4 text-slate-500">Loading leaderboard…</p>}

      {data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pl-4 pr-3 font-medium">#</th>
                  <th className="sticky left-0 z-10 bg-slate-50 py-2.5 pr-4 font-medium">Player</th>
                  <th className="py-2.5 pr-4 font-medium">Team</th>
                  {COLUMNS.map((c) => {
                    const active = c.sort !== undefined && c.sort === sort
                    const label = c.sort ? (
                      <button
                        className={`uppercase tracking-wide ${active ? 'font-semibold text-slate-900' : 'hover:text-slate-900'}`}
                        onClick={() => handleSort(c.sort!)}
                      >
                        {c.label}
                        <span className="ml-0.5 inline-block w-2 text-sky-600" aria-hidden>
                          {active ? (order === 'desc' ? '▾' : '▴') : ''}
                        </span>
                      </button>
                    ) : (
                      c.label
                    )

                    return (
                      <th
                        key={c.label}
                        className={`whitespace-nowrap py-2.5 pr-4 text-right font-medium ${active ? 'bg-sky-50' : ''}`}
                        aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
                      >
                        {c.description ? <Tooltip text={c.description}>{label}</Tooltip> : label}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className={isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                {data.rows.map((row, i) => (
                  <tr key={row.player_id} className="group border-b border-slate-100 last:border-0">
                    <td className="py-2 pl-4 pr-3 tabular-nums text-slate-400 group-hover:bg-slate-50">
                      {offset + i + 1}
                    </td>
                    <td className="sticky left-0 whitespace-nowrap bg-white py-2 pr-4 font-medium group-hover:bg-slate-50">
                      <Link
                        to={{ pathname: `/players/${row.player_id}`, search: gameType === 3 ? '?type=playoffs' : '' }}
                        className="text-slate-900 hover:text-sky-700 hover:underline"
                      >
                        {row.player_name}
                      </Link>
                      <span className="ml-1.5 text-xs text-slate-400">{row.position}</span>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-slate-500 group-hover:bg-slate-50">{row.teams}</td>
                    {COLUMNS.map((c) => (
                      <td
                        key={c.label}
                        className={`py-2 pr-4 text-right tabular-nums group-hover:bg-slate-50 ${
                          c.sort === sort ? 'bg-sky-50/60 font-semibold text-slate-900' : 'text-slate-700'
                        }`}
                      >
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span className="tabular-nums">
              {data.total === 0
                ? 'No players match'
                : `${offset + 1}–${Math.min(offset + PAGE_SIZE, data.total)} of ${data.total}`}
            </span>
            <div className="flex gap-2">
              <button
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white"
                disabled={offset === 0}
                onClick={() => setOffset(offset - PAGE_SIZE)}
              >
                ← Prev
              </button>
              <button
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white"
                disabled={offset + PAGE_SIZE >= data.total}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                Next →
              </button>
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
