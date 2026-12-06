// The cards in each leaderboard page's header: who leads the league right now.
import { useQueries, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { goalieLeaderboardQuery, teamLeaderboardQuery, topSkaterQuery } from '../api/queries'
import type { GoalieSeason, SkaterSeason, SkaterSort, TeamSeason } from '../api/types'
import { dec, pct, signed, svPct, toi } from '../format'
import { useScope } from '../hooks/useScope'
import { defaultGoalieMinGp, scaledFloor, seasonProgress } from '../seasons'
import HighlightCard, { HighlightSkeleton } from './HighlightCard'

function Row({ children }: { children: ReactNode }) {
  // phones and tablets: one swipeable row (cards snap into place); laptops: four across.
  // never a 2x2 grid, so every page's banner keeps the height of one card row
  return (
    <div className={`-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 lg:pb-0`}>
      {children}
    </div>
  )
}


interface SkaterCard {
  sort: SkaterSort
  label: string
  value: (r: SkaterSeason) => string
  note: (r: SkaterSeason) => string
  /** a rate: only players over the table's 5v5 minutes floor qualify */
  floor?: boolean
}

const count = (n: number | null) => String(n ?? 0)
const perGame = (r: SkaterSeason) => `in ${r.gp} GP`

/** the cards for each leaderboard tab (same ids as SkaterLeaderboard's ?tab=) */
function skaterCards(tab: string, inProgress: boolean): SkaterCard[] {
  switch (tab) {
    case 'playmaking':
      return [
        { sort: 'assists', label: 'Assists leader', value: (r) => count(r.assists), note: perGame },
        { sort: 'primary_assists', label: 'Primary assists', value: (r) => count(r.primary_assists), note: (r) => `of ${r.assists} assists` },
        { sort: 'primary_assists_per60_5v5', label: '5v5 A1 / 60', value: (r) => dec(r.primary_assists_per60_5v5), note: () => 'primary assists per 60', floor: true },
        { sort: 'points_per60_5v5', label: '5v5 points / 60', value: (r) => dec(r.points_per60_5v5), note: () => 'points per 60 at 5-on-5', floor: true },
      ]
    case 'defence':
      return [
        { sort: 'blocked_shots', label: 'Shot blocker', value: (r) => count(r.blocked_shots), note: () => 'blocked shots' },
        { sort: 'takeaways', label: 'Takeaways', value: (r) => count(r.takeaways), note: (r) => `${r.giveaways} giveaways` },
        { sort: 'penalty_diff', label: 'Penalty +/-', value: (r) => signed(r.penalty_diff, 0), note: (r) => `${r.penalties_drawn} drawn · ${r.penalties_taken} taken` },
        { sort: 'pk_toi_per_gp', label: 'Penalty killer', value: (r) => (r.pk_toi_per_gp === null ? '–' : toi(r.pk_toi_per_gp)), note: () => 'PK time per game', floor: true },
      ]
    case 'value':
      return [
        { sort: 'impact_total', label: 'Most valuable', value: (r) => signed(r.impact_total), note: () => 'goals above average' },
        { sort: 'impact_ev_offence', label: '5v5 offence', value: (r) => signed(r.impact_ev_offence), note: () => 'goals above average' },
        { sort: 'impact_pp', label: 'Power play', value: (r) => signed(r.impact_pp), note: () => 'goals above average' },
        { sort: 'impact_finishing', label: 'Finishing', value: (r) => signed(r.impact_finishing), note: (r) => `${r.goals} G on ${r.ixg.toFixed(1)} xG` },
      ]
    case 'streaks':
      return [
        // a "current" streak only means something while the season is being played
        inProgress
          ? { sort: 'current_point_run', label: 'Hot streak', value: (r) => count(r.current_point_run), note: () => 'games in a row with a point' }
          : { sort: 'point_game_pct', label: 'Point machine', value: (r) => pct(r.point_game_pct), note: () => 'of games with a point', floor: true },
        { sort: 'longest_point_streak', label: 'Longest streak', value: (r) => count(r.longest_point_streak), note: () => 'straight games with a point' },
        { sort: 'point_streakiness', label: 'Streakiest', value: (r) => signed(r.point_streakiness), note: () => '0 = random' },
        { sort: 'multi_point_games', label: 'Multi-point games', value: (r) => count(r.multi_point_games), note: perGame },
      ]
    default: // scoring
      return [
        { sort: 'points', label: 'Points leader', value: (r) => count(r.points), note: (r) => `${r.goals} G · ${r.assists} A in ${r.gp} GP` },
        { sort: 'goals', label: 'Goals leader', value: (r) => count(r.goals), note: perGame },
        { sort: 'goals_above_xg', label: 'Best finisher', value: (r) => signed(r.goals_above_xg), note: (r) => `${r.goals} G on ${r.ixg.toFixed(1)} xG` },
        { sort: 'ixg', label: 'Most chances', value: (r) => dec(r.ixg, 1), note: () => 'xG from his shots' },
      ]
  }
}

// the 5v5 minutes floor the table's rate tabs start with: 500 for a full season, 60 in
// the playoffs, scaled to how far the season has got
const FULL_SEASON_MIN_TOI = { 2: 500, 3: 60 } as const

/** the leaders for whichever leaderboard tab is open: switching tabs swaps the cards */
export function SkaterHighlights() {
  const { scope, seasons } = useScope()
  const [searchParams] = useSearchParams()
  const inProgress = scope.season === seasons[0].season
  const cards = skaterCards(searchParams.get('tab') ?? 'scoring', inProgress)
  const minToi = scaledFloor(FULL_SEASON_MIN_TOI[scope.gameType], seasonProgress(seasons, scope), 10)
  const results = useQueries({
    queries: cards.map((c) => topSkaterQuery(scope, c.sort, c.floor ? minToi : 0)),
  })

  return (
    <Row>
      {cards.map((c, i) => {
        const r = results[i].data?.rows[0]
        if (!r) return <HighlightSkeleton key={c.label} />
        return (
          <HighlightCard
            key={c.label}
            label={c.label}
            value={c.value(r)}
            note={c.note(r)}
            name={r.player_name}
            team={r.teams}
            playerId={r.player_id}
          />
        )
      })}
    </Row>
  )
}

/** the row with the highest (or lowest) value, skipping nulls */
function best<T>(rows: T[], value: (r: T) => number | null, lowest = false): T | undefined {
  let pick: T | undefined
  let pickValue = 0
  for (const r of rows) {
    const v = value(r)
    if (v === null) continue
    if (pick === undefined || (lowest ? v < pickValue : v > pickValue)) {
      pick = r
      pickValue = v
    }
  }
  return pick
}

export function GoalieHighlights() {
  const { scope, seasons } = useScope()
  const { data } = useQuery(goalieLeaderboardQuery(scope))
  if (!data) return <Row>{[0, 1, 2, 3].map((i) => <HighlightSkeleton key={i} />)}</Row>

  // same games floor the table starts with, so save % isn't won in 3 games
  const regulars = data.filter((g) => g.gp >= defaultGoalieMinGp(seasons, scope))
  const cards: { label: string; goalie: GoalieSeason | undefined; value: (g: GoalieSeason) => string; note: (g: GoalieSeason) => string }[] = [
    { label: 'GSAx leader', goalie: best(data, (g) => g.gsax), value: (g) => signed(g.gsax), note: (g) => `in ${g.gp} games` },
    { label: 'Best save %', goalie: best(regulars, (g) => g.save_pct), value: (g) => svPct(g.save_pct), note: (g) => `${g.saves} saves on ${g.shots_against} shots` },
    { label: 'Most wins', goalie: best(data, (g) => g.wins), value: (g) => String(g.wins), note: (g) => `${g.wins}-${g.losses}-${g.ot_losses}` },
    {
      // quality-start % rather than volatility: over a part season, volatility is mostly luck
      label: 'Most reliable',
      goalie: best(regulars, (g) => g.quality_start_pct),
      value: (g) => `${Math.round((g.quality_start_pct ?? 0) * 100)}%`,
      note: (g) => `quality starts: ${g.quality_starts} of ${g.starts}`,
    },
  ]
  return (
    <Row>
      {cards.map((c) =>
        c.goalie ? (
          <HighlightCard
            key={c.label}
            label={c.label}
            value={c.value(c.goalie)}
            note={c.note(c.goalie)}
            name={c.goalie.player_name}
            team={c.goalie.teams}
            playerId={c.goalie.player_id}
          />
        ) : (
          <HighlightSkeleton key={c.label} />
        ),
      )}
    </Row>
  )
}

export function TeamHighlights() {
  const { scope } = useScope()
  const { data } = useQuery(teamLeaderboardQuery(scope))
  if (!data) return <Row>{[0, 1, 2, 3].map((i) => <HighlightSkeleton key={i} />)}</Row>

  const playoffs = scope.gameType === 3
  const cards: { label: string; team: TeamSeason | undefined; value: (t: TeamSeason) => string; note: (t: TeamSeason) => string }[] = [
    playoffs
      ? { label: 'Most playoff wins', team: best(data, (t) => t.wins), value: (t) => String(t.wins), note: (t) => `${t.wins}-${t.losses} in ${t.gp} GP` }
      : {
          label: 'Points leader',
          team: best(data, (t) => t.points),
          value: (t) => String(t.points),
          note: (t) => `${t.wins}-${t.losses}-${t.ot_losses} in ${t.gp} GP`,
        },
    {
      label: 'Best 5v5 play',
      team: best(data, (t) => t.xgf_pct_5v5),
      value: (t) => `${((t.xgf_pct_5v5 ?? 0) * 100).toFixed(1)}%`,
      note: () => 'share of 5v5 expected goals',
    },
    { label: 'Best goaltending', team: best(data, (t) => t.gsax), value: (t) => signed(t.gsax), note: () => 'goals saved above expected' },
    {
      label: 'Best power play',
      team: best(data, (t) => t.pp_pct),
      value: (t) => `${((t.pp_pct ?? 0) * 100).toFixed(1)}%`,
      note: (t) => `${t.pp_goals} goals on ${t.pp_opportunities} chances`,
    },
  ]
  return (
    <Row>
      {cards.map((c) =>
        c.team ? (
          <HighlightCard
            key={c.label}
            label={c.label}
            value={c.value(c.team)}
            note={c.note(c.team)}
            name={c.team.team_name}
            team={c.team.abbrev}
            teamId={c.team.team_id}
          />
        ) : (
          <HighlightSkeleton key={c.label} />
        ),
      )}
    </Row>
  )
}
