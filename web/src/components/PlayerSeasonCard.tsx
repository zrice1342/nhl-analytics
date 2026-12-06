import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { PlayerSeason, Scope } from '../api/types'
import { dec, pct, pointRun, signed, signedPct, toi } from '../format'
import { GLOSSARY } from '../glossary'
import Breakdown from './Breakdown'
import Card from './Card'
import StatGrid, { type Stat } from './StatGrid'
import { seasonLabel } from '../seasons'

const SCORING: Stat<PlayerSeason>[] = [
  { label: 'GP', render: (s) => s.gp },
  { label: 'Goals', render: (s) => s.goals },
  { label: 'Assists', render: (s) => s.assists },
  { label: 'Points', render: (s) => s.points },
  {
    label: 'TOI / GP',
    description: GLOSSARY.toiPerGame,
    render: (s) => toi(s.toi_seconds / s.gp),
  },
  {
    label: 'P/60',
    description: GLOSSARY.pointsPer60,
    render: (s) => dec(s.points_per60),
  },
]

const ANALYTICS: Stat<PlayerSeason>[] = [
  {
    label: 'ixG',
    description: GLOSSARY.ixg,
    render: (s) => dec(s.ixg, 1),
  },
  {
    label: 'G − xG',
    description: GLOSSARY.goalsAboveXg,
    render: (s) => signed(s.goals_above_xg),
  },
  {
    label: 'CF%',
    description: GLOSSARY.playerCf,
    render: (s) => pct(s.cf_pct_5v5),
  },
  {
    label: 'xGF%',
    description: GLOSSARY.playerXgf,
    render: (s) => pct(s.xgf_pct_5v5),
  },
  {
    label: 'CF% rel',
    description: GLOSSARY.playerCfRel,
    render: (s) => signedPct(s.cf_pct_rel_5v5),
  },
  {
    label: 'xGF% rel',
    description: GLOSSARY.playerXgfRel,
    render: (s) => signedPct(s.xgf_pct_rel_5v5),
  },
]

const PLAYMAKING: Stat<PlayerSeason>[] = [
  { label: 'A1', description: GLOSSARY.a1, render: (s) => s.primary_assists },
  { label: '5v5 A1/60', description: GLOSSARY.a1Per60, render: (s) => dec(s.primary_assists_per60_5v5) },
  { label: '5v5 P/60', description: GLOSSARY.pointsPer60_5v5, render: (s) => dec(s.points_per60_5v5) },
  { label: 'Primary P%', description: GLOSSARY.primaryPointsPct, render: (s) => pct(s.primary_points_pct) },
  { label: 'PP P/60', description: GLOSSARY.ppPointsPer60, render: (s) => dec(s.pp_points_per60) },
  { label: 'xGF/60', description: GLOSSARY.onIceXgfPer60_5v5, render: (s) => dec(s.xgf_per60_5v5) },
]

const DEFENCE: Stat<PlayerSeason>[] = [
  { label: 'xGA/60', description: GLOSSARY.xgaPer60_5v5, render: (s) => dec(s.xga_per60_5v5) },
  { label: 'xGA/60 rel', description: GLOSSARY.xgaPer60Rel, render: (s) => signed(s.xga_per60_rel_5v5, 2) },
  {
    label: 'PK TOI / GP',
    description: GLOSSARY.pkToiPerGp,
    render: (s) => (s.pk_toi_per_gp === null ? '–' : toi(s.pk_toi_per_gp)),
  },
  {
    label: 'Penalty +/-',
    description: GLOSSARY.penaltyDiff,
    render: (s) => signed(s.penalty_diff, 0),
    note: (s) => `${s.penalties_drawn} drawn · ${s.penalties_taken} taken`,
  },
  { label: 'Blocks', description: GLOSSARY.blocks, render: (s) => s.blocked_shots },
  {
    label: 'Takeaways',
    description: GLOSSARY.takeaways,
    render: (s) => s.takeaways,
    note: (s) => `${s.giveaways} giveaways`,
  },
]

const STREAKS: Stat<PlayerSeason>[] = [
  {
    label: 'Streakiness',
    description: GLOSSARY.pointStreakiness,
    render: (s) => signed(s.point_streakiness),
    note: (s) => (s.goal_streakiness === null ? null : `goals ${signed(s.goal_streakiness)}`),
  },
  { label: 'Point games', description: GLOSSARY.pointGamePct, render: (s) => pct(s.point_game_pct) },
  { label: 'Best streak', description: GLOSSARY.longestPointStreak, render: (s) => s.longest_point_streak ?? '–' },
  { label: 'Worst drought', description: GLOSSARY.longestPointDrought, render: (s) => s.longest_point_drought ?? '–' },
  { label: 'Now', description: GLOSSARY.currentPointRun, render: (s) => pointRun(s.current_point_run) },
  {
    label: 'Multi-point',
    description: GLOSSARY.multiPointGames,
    render: (s) => s.multi_point_games ?? '–',
    note: (s) => (s.longest_goal_drought === null ? null : `goal drought ${s.longest_goal_drought}`),
  },
]

const USAGE: Stat<PlayerSeason>[] = [
  { label: 'OZ faceoff %', description: GLOSSARY.ozFaceoffPct, render: (s) => pct(s.oz_faceoff_pct) },
  { label: 'Teammate quality', description: GLOSSARY.qot, render: (s) => pct(s.qot_xgf_pct) },
  { label: 'Opponent quality', description: GLOSSARY.qoc, render: (s) => pct(s.qoc_xgf_pct) },
]

function ValueBreakdown({ row }: { row: PlayerSeason }) {
  if (row.impact_total === null) return null
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
        Value: goals above average
      </h3>
      <Breakdown
        items={[
          { label: '5v5 offence', description: GLOSSARY.impactEvOffence, value: row.impact_ev_offence },
          { label: '5v5 defence', description: GLOSSARY.impactEvDefence, value: row.impact_ev_defence },
          { label: 'Power play', description: GLOSSARY.impactPp, value: row.impact_pp },
          { label: 'Penalty kill', description: GLOSSARY.impactPk, value: row.impact_pk },
          { label: 'Finishing', description: GLOSSARY.impactFinishing, value: row.impact_finishing },
          { label: 'Penalties', description: GLOSSARY.impactPenalties, value: row.impact_penalties },
        ]}
        total={{ label: 'Goals above average', description: GLOSSARY.impactTotal, value: row.impact_total }}
      />
    </div>
  )
}

export default function PlayerSeasonCard({ playerId, scope }: { playerId: number; scope: Scope }) {
  // one request for every season/game type; the toggle just picks a row, so switching is instant
  const { data, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'seasons'],
    queryFn: ({ signal }) => getJson<PlayerSeason[]>(`/players/${playerId}/seasons`, {}, signal),
  })

  const title = `${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`

  if (error) return <p className="text-red-600">Failed to load season totals: {error.message}</p>
  if (isPending) return <Card title={title}><p className="text-sm text-slate-500">Loading…</p></Card>

  const row = data.find((s) => s.season === scope.season && s.game_type === scope.gameType)
  if (!row) {
    return (
      <Card title={title}>
        <p className="text-sm text-slate-500">{scope.gameType === 3 ? 'No playoff games.' : 'No regular-season games.'}</p>
      </Card>
    )
  }

  return (
    <Card title={title} subtitle={row.teams}>
      <div className="space-y-4">
        <StatGrid title="Scoring" stats={SCORING} row={row} />
        <StatGrid title="Shot quality & 5v5 on-ice" stats={ANALYTICS} row={row} />
        <StatGrid title="Playmaking" stats={PLAYMAKING} row={row} />
        <StatGrid title="Defence (5v5 on-ice)" stats={DEFENCE} row={row} />
        <StatGrid title="Streaks" stats={STREAKS} row={row} />
        <StatGrid title="Usage (5v5)" stats={USAGE} row={row} />
        <ValueBreakdown row={row} />
      </div>
    </Card>
  )
}
