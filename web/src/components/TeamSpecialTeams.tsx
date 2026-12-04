import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, TeamSeason, UnitSeason } from '../api/types'
import { dec, pct } from '../format'
import { GLOSSARY } from '../glossary'
import { useUnits } from '../hooks/useUnits'
import { leagueSpecialTeams, ordinal, rankOf, type LeagueSpecialTeams } from '../league'
import Card from './Card'
import StatGrid, { type Stat } from './StatGrid'
import UnitTable from './UnitTable'

// special-teams units split up far more than lines (a team's top PK unit may have
// ~45 minutes together), so they get a lower threshold than 5-on-5 lines
const minToiFor = (gameType: GameType) => (gameType === 3 ? 3 : 10)

function summaryStats(teams: TeamSeason[], league: LeagueSpecialTeams): Stat<TeamSeason>[] {
  const note = (value: (t: TeamSeason) => number | null, avg: string, lowerIsBetter = false) => (t: TeamSeason) => {
    const rank = rankOf(teams, t.team_id, value, lowerIsBetter)
    return rank === null ? null : `${ordinal(rank)} of ${teams.length} · avg ${avg}`
  }
  return [
    {
      label: 'PP%',
      description: GLOSSARY.ppPct,
      render: (t) => pct(t.pp_pct),
      note: note((t) => t.pp_pct, pct(league.ppPct)),
    },
    {
      label: 'PP xGF/60',
      description: GLOSSARY.ppUnitXgfPer60,
      render: (t) => dec(t.pp_xgf_per60),
      note: note((t) => t.pp_xgf_per60, dec(league.ppXgfPer60)),
    },
    {
      label: 'Power plays',
      description: GLOSSARY.powerPlaysDrawn,
      render: (t) => t.pp_opportunities,
      note: note((t) => t.pp_opportunities, league.powerPlaysPerTeam.toFixed(0)),
    },
    {
      label: 'PK%',
      description: GLOSSARY.pkPct,
      render: (t) => pct(t.pk_pct),
      note: note((t) => t.pk_pct, pct(league.pkPct)),
    },
    {
      label: 'PK xGA/60',
      description: GLOSSARY.pkXgaPer60Team,
      render: (t) => dec(t.pk_xga_per60),
      note: note((t) => t.pk_xga_per60, dec(league.pkXgaPer60), true),
    },
    {
      label: 'Times shorthanded',
      description: GLOSSARY.timesShorthanded,
      render: (t) => t.times_shorthanded,
      note: note((t) => t.times_shorthanded, league.powerPlaysPerTeam.toFixed(0), true),
    },
  ]
}

interface Props {
  teamId: number
  gameType: GameType
  season: TeamSeason | undefined
}

export default function TeamSpecialTeams({ teamId, gameType, season }: Props) {
  const minToi = minToiFor(gameType)
  const units = useUnits(teamId, gameType, minToi)
  // same queryKey as the Teams standings page, so it's usually already cached
  const { data: teams } = useQuery({
    queryKey: ['leaderboard', 'teams', gameType],
    queryFn: ({ signal }) => getJson<TeamSeason[]>('/leaderboards/teams', { game_type: gameType }, signal),
  })

  if (units.error) return <p className="text-red-600">Failed to load units: {units.error.message}</p>

  const league = teams && teams.length > 0 ? leagueSpecialTeams(teams) : undefined
  const byType = (type: UnitSeason['unit_type']) => units.data?.filter((u) => u.unit_type === type) ?? []
  const loading = <p className="px-5 pb-5 text-sm text-slate-500">Loading…</p>

  return (
    <>
      {season && teams && league && (
        <Card title="Special teams" subtitle={`Rank among ${teams.length} teams and league average under each number`}>
          <StatGrid title="Power play & penalty kill" stats={summaryStats(teams, league)} row={season} />
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          flush
          title="Power-play units"
          subtitle={`All skaters on together · ${minToi}+ min${league ? ` · league average ${dec(league.ppXgfPer60)} xGF/60` : ''}`}
        >
          {units.isPending ? loading : (
            <UnitTable
              units={byType('PP')}
              gameType={gameType}
              variant="pp"
              leagueRate={league?.ppXgfPer60}
              emptyText="No power-play unit with enough time together."
            />
          )}
        </Card>
        <Card
          flush
          title="Penalty-kill units"
          subtitle={`All skaters on together · ${minToi}+ min${league ? ` · league average ${dec(league.pkXgaPer60)} xGA/60` : ''}`}
        >
          {units.isPending ? loading : (
            <UnitTable
              units={byType('PK')}
              gameType={gameType}
              variant="pk"
              leagueRate={league?.pkXgaPer60}
              emptyText="No penalty-kill unit with enough time together."
            />
          )}
        </Card>
      </div>
    </>
  )
}
