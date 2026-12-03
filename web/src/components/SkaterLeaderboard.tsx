import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { SkaterSeason, SkaterSort } from '../api/types'
import { Link } from 'react-router'
import Tooltip from './Tooltip'
import { useGameType } from '../hooks/useGameType'
import GameTypeToggle from './GameTypeToggle'

type Position = 'F' | 'D' | undefined

const pct = (v: number | null) => (v === null ? '–' : (v * 100).toFixed(1))
const signed = (v: number | null) => (v === null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}`)
const dec = (v: number | null, digits = 2) => (v === null ? '–' : v.toFixed(digits))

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
    render: (r) => signed(r.xgf_pct_rel_5v5),
  },
]


export default function SkaterLeaderboard() {
  const [gameType, setGameType] = useGameType()
  const [position, setPosition] = useState<Position>(undefined)
  const [sort, setSort] = useState<SkaterSort>('points')
  const [minToi, setMinToi] = useState(0)

  const { data, error, isPending, isFetching } = useQuery({
    queryKey: ['leaderboard', 'skaters', { gameType, position, sort, minToi }],
    queryFn: ({ signal }) =>
      getJson<SkaterSeason[]>(
        '/leaderboards/skaters',
        { game_type: gameType, position, sort, min_toi_5v5_minutes: minToi, limit: 50 },
        signal,
      ),
    placeholderData: keepPreviousData,
  })

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
        <GameTypeToggle value={gameType} onChange={setGameType} />
        <label className="flex items-center gap-2">
          Position
          <select
            className="rounded border px-2 py-1"
            value={position ?? ''}
            onChange={(e) => setPosition((e.target.value || undefined) as Position)}
          >
            <option value="">All</option>
            <option value="F">Forwards</option>
            <option value="D">Defense</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          Min 5v5 TOI (min)
          <input
            type="number"
            min={0}
            step={50}
            className="w-24 rounded border px-2 py-1"
            value={minToi}
            onChange={(e) => setMinToi(Math.max(0, Number(e.target.value)))}
          />
        </label>
        {isFetching && <span className="text-gray-400">Loading…</span>}
      </div>

      {error && <p className="text-red-600">Failed to load: {error.message}</p>}
      {isPending && !error && <p className="text-gray-500">Loading leaderboard…</p>}

      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-gray-500">
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Player</th>
                <th className="py-2 pr-4">Team</th>
                {COLUMNS.map((c) => {
                const label = c.sort ? (
                    <button
                    className={c.sort === sort ? 'font-bold text-black' : 'hover:text-black'}
                    onClick={() => setSort(c.sort!)}
                    >
                    {c.label}
                    </button>
                ) : (
                    c.label
                )

                return (
                    <th key={c.label} className="py-2 pr-4 text-right">
                    {c.description ? <Tooltip text={c.description}>{label}</Tooltip> : label}
                    </th>
                )
                })}
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => (
                <tr key={row.player_id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="py-1.5 pr-4 text-gray-400">{i + 1}</td>
                  <td className="py-1.5 pr-4 font-medium">
                    <Link to={`/players/${row.player_id}`} className="hover:underline">
                        {row.player_name}
                    </Link>
                    </td>
                  <td className="py-1.5 pr-4 text-gray-500">{row.teams}</td>
                  {COLUMNS.map((c) => (
                    <td key={c.label} className="py-1.5 pr-4 text-right tabular-nums">
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
