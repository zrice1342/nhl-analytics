import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { getJson } from '../api/client'
import type { GameType, SkaterLeaderboardPage, SkaterSeason, SkaterSort, SortOrder } from '../api/types'
import { dec, pct, pointRun, signed, signedPct, toi } from '../format'
import { scopeParams, useScope, useScopeSearch } from '../hooks/useScope'
import { useTab } from '../hooks/useTab'
import { GLOSSARY } from '../glossary'
import { scaledFloor, seasonProgress } from '../seasons'
import Card from './Card'
import ScopeControls from './ScopeControls'
import SortableTh from './SortableTh'
import TeamLinks from './TeamLinks'

type Position = 'F' | 'D' | undefined

const PAGE_SIZE = 50

interface Column {
  label: string
  sort: SkaterSort
  description?: string
  /** true when a smaller number is better (xGA/60, penalties taken): first click sorts ascending */
  lowerIsBetter?: boolean
  render: (row: SkaterSeason) => string | number
}

const GP: Column = { label: 'GP', sort: 'gp', render: (r) => r.gp }

const SCORING: Column[] = [
  GP,
  { label: 'G', sort: 'goals', render: (r) => r.goals },
  { label: 'A', sort: 'assists', render: (r) => r.assists },
  { label: 'P', sort: 'points', render: (r) => r.points },
  { label: 'ixG', sort: 'ixg', description: GLOSSARY.ixg, render: (r) => dec(r.ixg, 1) },
  { label: 'G-xG', sort: 'goals_above_xg', description: GLOSSARY.goalsAboveXg, render: (r) => dec(r.goals_above_xg, 1) },
  { label: 'P/60', sort: 'points_per60', description: GLOSSARY.pointsPer60, render: (r) => dec(r.points_per60) },
  { label: 'CF%', sort: 'cf_pct_5v5', description: GLOSSARY.playerCf, render: (r) => pct(r.cf_pct_5v5) },
  { label: 'xGF%', sort: 'xgf_pct_5v5', description: GLOSSARY.playerXgf, render: (r) => pct(r.xgf_pct_5v5) },
  { label: 'xGF% rel', sort: 'xgf_pct_rel_5v5', description: GLOSSARY.playerXgfRel, render: (r) => signedPct(r.xgf_pct_rel_5v5) },
]

const PLAYMAKING: Column[] = [
  GP,
  { label: 'A', sort: 'assists', render: (r) => r.assists },
  { label: 'A1', sort: 'primary_assists', description: GLOSSARY.a1, render: (r) => r.primary_assists },
  { label: '5v5 A1/60', sort: 'primary_assists_per60_5v5', description: GLOSSARY.a1Per60, render: (r) => dec(r.primary_assists_per60_5v5) },
  { label: '5v5 P/60', sort: 'points_per60_5v5', description: GLOSSARY.pointsPer60_5v5, render: (r) => dec(r.points_per60_5v5) },
  { label: 'Prim. P%', sort: 'primary_points_pct', description: GLOSSARY.primaryPointsPct, render: (r) => pct(r.primary_points_pct) },
  { label: 'PP P/60', sort: 'pp_points_per60', description: GLOSSARY.ppPointsPer60, render: (r) => dec(r.pp_points_per60) },
  { label: 'xGF/60', sort: 'xgf_per60_5v5', description: GLOSSARY.onIceXgfPer60_5v5, render: (r) => dec(r.xgf_per60_5v5) },
]

const DEFENCE: Column[] = [
  GP,
  { label: 'xGA/60', sort: 'xga_per60_5v5', lowerIsBetter: true, description: GLOSSARY.xgaPer60_5v5, render: (r) => dec(r.xga_per60_5v5) },
  { label: 'xGA/60 rel', sort: 'xga_per60_rel_5v5', lowerIsBetter: true, description: GLOSSARY.xgaPer60Rel, render: (r) => signed(r.xga_per60_rel_5v5, 2) },
  { label: 'CA/60', sort: 'ca_per60_5v5', lowerIsBetter: true, description: GLOSSARY.caPer60_5v5, render: (r) => dec(r.ca_per60_5v5, 1) },
  { label: 'PK TOI/GP', sort: 'pk_toi_per_gp', description: GLOSSARY.pkToiPerGp, render: (r) => (r.pk_toi_per_gp === null ? '–' : toi(r.pk_toi_per_gp)) },
  { label: 'Drawn', sort: 'penalties_drawn', description: GLOSSARY.penaltiesDrawn, render: (r) => r.penalties_drawn },
  { label: 'Taken', sort: 'penalties_taken', lowerIsBetter: true, description: GLOSSARY.penaltiesTaken, render: (r) => r.penalties_taken },
  { label: 'Pen +/-', sort: 'penalty_diff', description: GLOSSARY.penaltyDiff, render: (r) => signed(r.penalty_diff, 0) },
  { label: 'BLK', sort: 'blocked_shots', description: GLOSSARY.blocks, render: (r) => r.blocked_shots },
  { label: 'TK', sort: 'takeaways', description: GLOSSARY.takeaways, render: (r) => r.takeaways },
  { label: 'GV', sort: 'giveaways', lowerIsBetter: true, description: GLOSSARY.giveaways, render: (r) => r.giveaways },
]

const VALUE: Column[] = [
  GP,
  { label: 'Goals +/- avg', sort: 'impact_total', description: GLOSSARY.impactTotal, render: (r) => signed(r.impact_total) },
  { label: 'Pts vs sust.', sort: 'points_vs_sustainable', description: GLOSSARY.ptsVsSustainable, render: (r) => signed(r.points_vs_sustainable) },
  { label: '5v5 off', sort: 'impact_ev_offence', description: GLOSSARY.impactEvOffence, render: (r) => signed(r.impact_ev_offence) },
  { label: '5v5 def', sort: 'impact_ev_defence', description: GLOSSARY.impactEvDefence, render: (r) => signed(r.impact_ev_defence) },
  { label: 'PP', sort: 'impact_pp', description: GLOSSARY.impactPp, render: (r) => signed(r.impact_pp) },
  { label: 'PK', sort: 'impact_pk', description: GLOSSARY.impactPk, render: (r) => signed(r.impact_pk) },
  { label: 'Finishing', sort: 'impact_finishing', description: GLOSSARY.impactFinishing, render: (r) => signed(r.impact_finishing) },
  { label: 'Penalties', sort: 'impact_penalties', description: GLOSSARY.impactPenalties, render: (r) => signed(r.impact_penalties) },
  { label: 'OZ FO%', sort: 'oz_faceoff_pct', description: GLOSSARY.ozFaceoffPct, render: (r) => pct(r.oz_faceoff_pct) },
  { label: 'QoT', sort: 'qot_xgf_pct', description: GLOSSARY.qot, render: (r) => pct(r.qot_xgf_pct) },
  { label: 'QoC', sort: 'qoc_xgf_pct', description: GLOSSARY.qoc, render: (r) => pct(r.qoc_xgf_pct) },
]

const STREAKS: Column[] = [
  GP,
  { label: 'P', sort: 'points', render: (r) => r.points },
  { label: 'Streakiness', sort: 'point_streakiness', description: GLOSSARY.pointStreakiness, render: (r) => signed(r.point_streakiness) },
  { label: 'G streakiness', sort: 'goal_streakiness', description: GLOSSARY.goalStreakiness, render: (r) => signed(r.goal_streakiness) },
  { label: 'Point games', sort: 'point_game_pct', description: GLOSSARY.pointGamePct, render: (r) => pct(r.point_game_pct) },
  { label: 'Streak', sort: 'longest_point_streak', description: GLOSSARY.longestPointStreak, render: (r) => r.longest_point_streak ?? '–' },
  { label: 'Drought', sort: 'longest_point_drought', lowerIsBetter: true, description: GLOSSARY.longestPointDrought, render: (r) => r.longest_point_drought ?? '–' },
  { label: 'Now', sort: 'current_point_run', description: GLOSSARY.currentPointRun, render: (r) => pointRun(r.current_point_run) },
  { label: 'G drought', sort: 'longest_goal_drought', lowerIsBetter: true, description: GLOSSARY.longestGoalDrought, render: (r) => r.longest_goal_drought ?? '–' },
  { label: 'Multi-pt', sort: 'multi_point_games', description: GLOSSARY.multiPointGames, render: (r) => r.multi_point_games ?? '–' },
]

type View = 'value' | 'scoring' | 'playmaking' | 'defence' | 'streaks'

const VIEWS: Record<View, { label: string; columns: Column[]; sort: SkaterSort; order: SortOrder; hasFloor: boolean }> = {
  // a season total, so no TOI floor: low-minute players sit near 0, not at the extremes
  scoring: { label: 'Scoring', columns: SCORING, sort: 'points', order: 'desc', hasFloor: false },
  // per-60 rates are noise for players with a handful of games, so these views start with a TOI floor
  playmaking: { label: 'Playmaking', columns: PLAYMAKING, sort: 'primary_assists_per60_5v5', order: 'desc', hasFloor: true },
  defence: { label: 'Defence', columns: DEFENCE, sort: 'xga_per60_rel_5v5', order: 'asc', hasFloor: true },
  value: { label: 'Value', columns: VALUE, sort: 'impact_total', order: 'desc', hasFloor: false },
  // no floor needed: streakiness is blank until a player has 20 games and 5 with / 5 without a point
  streaks: { label: 'Streaks', columns: STREAKS, sort: 'point_streakiness', order: 'desc', hasFloor: false },
}
// 5v5 minutes for a full season; a season in progress scales it down (seasonProgress)
const FULL_SEASON_MIN_TOI: Record<GameType, number> = { 2: 500, 3: 60 }
const VIEW_IDS = Object.keys(VIEWS) as View[]

export default function SkaterLeaderboard() {
  const { scope, seasons } = useScope()
  const search = useScopeSearch()
  const [position, setPosition] = useState<Position>(undefined)
  const [view, setView] = useTab(VIEW_IDS, 'scoring')
  const columns = VIEWS[view].columns
  const [sort, setSort] = useState<SkaterSort>(VIEWS[view].sort)
  const [order, setOrder] = useState<SortOrder>(VIEWS[view].order)
  // null = the view's default floor for this season, so it follows season / game type / view
  // changes; once the user types, their number sticks. The input keeps the raw text so it
  // can be emptied while typing; the query uses the parsed number.
  const [minToiInput, setMinToiInput] = useState<string | null>(null)
  const defaultMinToi = VIEWS[view].hasFloor
    ? String(scaledFloor(FULL_SEASON_MIN_TOI[scope.gameType], seasonProgress(seasons, scope), 10))
    : ''
  const minToiText = minToiInput ?? defaultMinToi
  const minToi = Math.max(0, Math.floor(Number(minToiText) || 0))
  const [offset, setOffset] = useState(0)

  const { data, error, isPending, isFetching } = useQuery({
    queryKey: ['leaderboard', 'skaters', { ...scopeParams(scope), position, sort, order, minToi, offset }],
    queryFn: ({ signal }) =>
      getJson<SkaterLeaderboardPage>(
        '/leaderboards/skaters',
        { ...scopeParams(scope), position, sort, order, min_toi_5v5_minutes: minToi, limit: PAGE_SIZE, offset },
        signal,
      ),
    placeholderData: keepPreviousData,
  })

  // filter/sort changes reset to page 1 in the same event (no useEffect -> no stale-offset fetch)
  function handleSort(col: Column) {
    if (col.sort === sort) {
      setOrder(order === 'desc' ? 'asc' : 'desc')
    } else {
      setSort(col.sort)
      setOrder(col.lowerIsBetter ? 'asc' : 'desc')
    }
    setOffset(0)
  }

  function changeView(next: View) {
    setView(next)
    setSort(VIEWS[next].sort)
    setOrder(VIEWS[next].order)
    setOffset(0)
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Stat view">
        {VIEW_IDS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === view}
            onClick={() => changeView(v)}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              v === view ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {VIEWS[v].label}
          </button>
        ))}
      </div>
      <ScopeControls onChange={() => setOffset(0)} />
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
          value={minToiText}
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
          {/* the loading fade sits on this div, not the <tbody>: iOS Safari doesn't repaint a
              table section's opacity change under sticky cells, leaving the stats blank */}
          <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pl-4 pr-3 font-medium">#</th>
                  <th className="sticky left-0 z-10 bg-slate-50 py-2.5 pr-4 font-medium">Player</th>
                  <th className="py-2.5 pr-4 font-medium">Team</th>
                  {columns.map((c) => (
                    <SortableTh
                      key={c.label}
                      label={c.label}
                      description={c.description}
                      active={c.sort === sort}
                      order={order}
                      onClick={() => handleSort(c)}
                      className="pr-4"
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr key={row.player_id} className="group border-b border-slate-100 last:border-0">
                    <td className="py-2 pl-4 pr-3 tabular-nums text-slate-400 group-hover:bg-slate-50">
                      {offset + i + 1}
                    </td>
                    <td className="sticky left-0 whitespace-nowrap bg-white py-2 pr-4 font-medium group-hover:bg-slate-50">
                      <Link
                        to={{ pathname: `/players/${row.player_id}`, search }}
                        className="text-slate-900 hover:text-sky-700 hover:underline"
                      >
                        {row.player_name}
                      </Link>
                      <span className="ml-1.5 text-xs text-slate-400">{row.position}</span>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-slate-500 group-hover:bg-slate-50">
                      <TeamLinks teams={row.teams} />
                    </td>
                    {columns.map((c) => (
                      <td
                        key={c.label}
                        className={`whitespace-nowrap py-2 pr-4 text-right tabular-nums group-hover:bg-slate-50 ${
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
