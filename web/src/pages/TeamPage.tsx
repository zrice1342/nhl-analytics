import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Team, TeamSeason } from '../api/types'
import ScopeControls from '../components/ScopeControls'
import TeamGameLog from '../components/TeamGameLog'
import TeamChanges from '../components/TeamChanges'
import TeamGoalBreakdown from '../components/TeamGoalBreakdown'
import TeamLines from '../components/TeamLines'
import TeamRoster from '../components/TeamRoster'
import TeamSeasonCard from '../components/TeamSeasonCard'
import TeamSpecialTeams from '../components/TeamSpecialTeams'
import TeamShotMap from '../components/TeamShotMap'
import TeamSplits from '../components/TeamSplits'
import TeamXgfChart from '../components/TeamXgfChart'
import { seasonLabel } from '../seasons'
import Tabs from '../components/Tabs'
import PageHero from '../components/PageHero'
import PageSkeleton from '../components/PageSkeleton'
import TeamLogo from '../components/TeamLogo'
import { teamColors } from '../teams'
import { useScope, useScopeSearch } from '../hooks/useScope'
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
  const { scope } = useScope()
  const search = useScopeSearch()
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
  if (isPending) return <PageSkeleton />

  const { accent } = teamColors(team.abbrev)
  const season = seasons?.find((s) => s.season === scope.season && s.game_type === scope.gameType)
  const playedPlayoffs = seasons?.some((s) => s.season === scope.season && s.game_type === 3)
  const noPlayoffs = scope.gameType === 3 && seasons !== undefined && !playedPlayoffs

  return (
    <div className="space-y-6">
      <PageHero
        accent={accent}
        back={
          <Link to={{ pathname: '/teams', search }} className="hover:text-white">
            ← Teams
          </Link>
        }
        media={
          <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 sm:h-28 sm:w-28">
            <TeamLogo abbrev={team.abbrev} dark className="h-20 w-20 sm:h-24 sm:w-24" />
          </span>
        }
        eyebrow={team.city ?? team.abbrev}
        title={team.team_name}
        subtitle={
          season && (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="font-display text-2xl font-bold text-white">
                  {season.wins}-{season.losses}
                  {scope.gameType === 2 && `-${season.ot_losses}`}
                </span>{' '}
                record
              </span>
              {scope.gameType === 2 && (
                <span>
                  <span className="font-display text-2xl font-bold text-white">{season.points}</span> pts
                </span>
              )}
              <span>
                <span className="font-display text-2xl font-bold text-white">
                  {season.goal_diff > 0 ? '+' : ''}
                  {season.goal_diff}
                </span>{' '}
                goal diff
              </span>
            </span>
          )
        }
        actions={<ScopeControls />}
      />

      <Tabs tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'overview' && (
          <>
            {seasons && (
              <TeamSeasonCard
                season={season}
                title={`${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`}
              />
            )}
            {season && <TeamGoalBreakdown season={season} scope={scope} />}
            <TeamChanges teamId={id} scope={scope} />
            {noPlayoffs ? null : (
              <>
                <TeamXgfChart teamId={id} scope={scope} />
                <TeamShotMap teamId={id} scope={scope} />
              </>
            )}
          </>
        )}
        {tab === 'roster' &&
          (noPlayoffs ? <NoPlayoffs /> : <TeamRoster teamId={id} abbrev={team.abbrev} scope={scope} />)}
        {tab === 'lines' && (noPlayoffs ? <NoPlayoffs /> : <TeamLines teamId={id} scope={scope} />)}
        {tab === 'special' &&
          (noPlayoffs ? <NoPlayoffs /> : <TeamSpecialTeams teamId={id} scope={scope} season={season} />)}
        {tab === 'games' &&
          (noPlayoffs ? (
            <NoPlayoffs />
          ) : (
            <>
              <TeamSplits teamId={id} scope={scope} />
              <TeamGameLog teamId={id} scope={scope} />
            </>
          ))}
      </Tabs>
    </div>
  )
}
