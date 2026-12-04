import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Team, TeamSeason } from '../api/types'
import GameTypeToggle from '../components/GameTypeToggle'
import TeamGameLog from '../components/TeamGameLog'
import TeamGoalBreakdown from '../components/TeamGoalBreakdown'
import TeamLines from '../components/TeamLines'
import TeamRoster from '../components/TeamRoster'
import TeamSeasonCard from '../components/TeamSeasonCard'
import TeamSpecialTeams from '../components/TeamSpecialTeams'
import TeamShotMap from '../components/TeamShotMap'
import TeamSplits from '../components/TeamSplits'
import TeamXgfChart from '../components/TeamXgfChart'
import { SEASON, SEASON_LABEL } from '../format'
import Tabs from '../components/Tabs'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'
import { useTab } from '../hooks/useTab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'roster', label: 'Roster' },
  { id: 'lines', label: 'Lines' },
  { id: 'special', label: 'Special teams' },
  { id: 'games', label: 'Games' },
] as const
const TAB_IDS = TABS.map((t) => t.id)

function NoPlayoffs() {
  return <p className="text-sm text-slate-500">Did not make the playoffs.</p>
}

export default function TeamPage() {
  const { teamId } = useParams()
  const id = Number(teamId)
  const validId = Number.isInteger(id) && id > 0
  const [gameType, setGameType] = useGameType()
  const [tab, setTab] = useTab(TAB_IDS, 'overview')

  const { data: team, error, isPending } = useQuery({
    queryKey: ['team', id],
    queryFn: ({ signal }) => getJson<Team>(`/teams/${id}`, {}, signal),
    enabled: validId,
  })
  const { data: seasons } = useQuery({
    queryKey: ['team', id, 'seasons'],
    queryFn: ({ signal }) => getJson<TeamSeason[]>(`/teams/${id}/seasons`, {}, signal),
    enabled: validId,
  })

  if (!validId || (error instanceof ApiError && error.status === 404)) {
    return <p className="text-slate-500">Team not found.</p>
  }
  if (error) return <p className="text-red-600">Failed to load team: {error.message}</p>
  if (isPending) return <p className="text-slate-500">Loading…</p>

  const season = seasons?.find((s) => s.season === SEASON && s.game_type === gameType)
  const playedPlayoffs = seasons?.some((s) => s.season === SEASON && s.game_type === 3)
  const noPlayoffs = gameType === 3 && seasons !== undefined && !playedPlayoffs

  return (
    <div className="space-y-6">
      <div>
        <Link to={{ pathname: '/teams', search: gameTypeSearch(gameType) }} className="text-sm text-slate-500 hover:text-slate-900">
          ← Teams
        </Link>
        <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{team.team_name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white">{team.abbrev}</span>
              {season && (
                <span className="text-slate-500">
                  {season.wins}-{season.losses}-{season.ot_losses} · {season.points} pts
                </span>
              )}
            </div>
          </div>
          <GameTypeToggle value={gameType} onChange={setGameType} />
        </header>
      </div>

      <Tabs tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'overview' && (
          <>
            {seasons && (
              <TeamSeasonCard
                season={season}
                title={`${SEASON_LABEL} ${gameType === 3 ? 'playoffs' : 'regular season'}`}
              />
            )}
            {season && <TeamGoalBreakdown season={season} gameType={gameType} />}
            {noPlayoffs ? null : (
              <>
                <TeamXgfChart teamId={id} gameType={gameType} />
                <TeamShotMap teamId={id} gameType={gameType} />
              </>
            )}
          </>
        )}
        {tab === 'roster' &&
          (noPlayoffs ? <NoPlayoffs /> : <TeamRoster teamId={id} abbrev={team.abbrev} gameType={gameType} />)}
        {tab === 'lines' && (noPlayoffs ? <NoPlayoffs /> : <TeamLines teamId={id} gameType={gameType} />)}
        {tab === 'special' &&
          (noPlayoffs ? <NoPlayoffs /> : <TeamSpecialTeams teamId={id} gameType={gameType} season={season} />)}
        {tab === 'games' &&
          (noPlayoffs ? (
            <NoPlayoffs />
          ) : (
            <>
              <TeamSplits teamId={id} gameType={gameType} />
              <TeamGameLog teamId={id} gameType={gameType} />
            </>
          ))}
      </Tabs>
    </div>
  )
}
