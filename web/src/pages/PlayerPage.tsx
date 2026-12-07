import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Player } from '../api/types'
import ScopeControls from '../components/ScopeControls'
import GoalieGameLog from '../components/GoalieGameLog'
import GoalieGsaxChart from '../components/GoalieGsaxChart'
import GoalieSeasonCard from '../components/GoalieSeasonCard'
import PlayerGameLog from '../components/PlayerGameLog'
import PlayerLinemates from '../components/PlayerLinemates'
import PlayerPercentiles from '../components/PlayerPercentiles'
import PlayerWowy from '../components/PlayerWowy'
import PlayerScoringBreakdown from '../components/PlayerScoringBreakdown'
import PlayerScoringTrend from '../components/PlayerScoringTrend'
import PlayerSeasonCard from '../components/PlayerSeasonCard'
import PlayerSituations from '../components/PlayerSituations'
import PlayerShotMap from '../components/PlayerShotMap'
import PlayerTimeline from '../components/PlayerTimeline'
import PlayerChanges from '../components/PlayerChanges'
import Tabs from '../components/Tabs'
import Headshot from '../components/Headshot'
import PageHero from '../components/PageHero'
import PageSkeleton from '../components/PageSkeleton'
import TeamLogo from '../components/TeamLogo'
import { teamColors } from '../teams'
import { useScope, useScopeSearch } from '../hooks/useScope'
import { useTab } from '../hooks/useTab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'stats', label: 'Stats' },
  { id: 'linemates', label: 'Linemates' },
  { id: 'games', label: 'Games' },
] as const
const TAB_IDS = TABS.map((t) => t.id)
type TabId = (typeof TAB_IDS)[number]
const POSITION_NAMES: Record<string, string> = { C: 'Centre', L: 'Left wing', R: 'Right wing', D: 'Defence', G: 'Goalie' }
// goalies have no linemates, and their overview already holds their stats
const GOALIE_TABS: readonly { id: TabId; label: string }[] = TABS.filter((t) => t.id !== 'linemates' && t.id !== 'stats')

export default function PlayerPage() {
  const { playerId } = useParams()
  const id = Number(playerId)
  const validId = Number.isInteger(id) && id > 0
  const { scope } = useScope()
  const search = useScopeSearch()
  const [tab, setTab] = useTab(TAB_IDS, 'overview')
  const { data: player, error, isPending } = useQuery({
    queryKey: ['player', id],
    queryFn: ({ signal }) => getJson<Player>(`/players/${id}`, {}, signal),
    enabled: validId,
  })

  if (!validId || (error instanceof ApiError && error.status === 404)) {
    return <p className="text-slate-500">Player not found.</p>
  }
  if (error) return <p className="text-red-600">Failed to load player: {error.message}</p>
  if (isPending) return <PageSkeleton />

  const goalie = player.is_goalie
  const { color, accent } = teamColors(player.current_team_abbrev)
  const tabs = goalie ? GOALIE_TABS : TABS
  // ?tab=linemates on a goalie's page falls back to the overview
  const shownTab = tabs.some((t) => t.id === tab) ? tab : 'overview'

  return (
    <div className="space-y-6">
      <PageHero
        accent={accent}
        back={
          <Link to={{ pathname: goalie ? '/goalies' : '/skaters', search }} className="hover:text-white">
            ← {goalie ? 'Goalies' : 'Skaters'}
          </Link>
        }
        media={
          <Headshot
            url={player.headshot_url}
            name={player.full_name}
            color={color}
            className="h-24 w-24 ring-4 sm:h-28 sm:w-28"
          />
        }
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-2">
            {player.sweater_number !== null && <span>#{player.sweater_number}</span>}
            <span>{POSITION_NAMES[player.position] ?? player.position}</span>
          </span>
        }
        title={player.full_name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              to={{ pathname: `/teams/${player.current_team_id}`, search }}
              title={`${player.current_team_abbrev} team stats and lines`}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-0.5 font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
            >
              <TeamLogo abbrev={player.current_team_abbrev} dark className="h-5 w-5" />
              {player.current_team_abbrev}
            </Link>
            <span>
              NHL games {player.first_game_date} to {player.last_game_date}
            </span>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={{ pathname: '/compare', search: `${search ? `${search}&` : '?'}p=${id}` }}
              className="rounded-lg bg-white/10 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/20 hover:bg-white/20"
            >
              Compare
            </Link>
            <ScopeControls />
          </div>
        }
      />

      <Tabs tabs={tabs} value={shownTab} onChange={setTab}>
        {goalie && shownTab === 'overview' && (
          <>
            <GoalieSeasonCard playerId={id} scope={scope} />
            <PlayerPercentiles playerId={id} scope={scope} />
            <GoalieGsaxChart playerId={id} scope={scope} />
          </>
        )}
        {goalie && shownTab === 'games' && <GoalieGameLog playerId={id} scope={scope} />}
        {!goalie && tab === 'overview' && (
          <>
            <PlayerChanges playerId={id} scope={scope} />
            <PlayerScoringBreakdown playerId={id} scope={scope} />
            <PlayerPercentiles playerId={id} scope={scope} />
            {/* the timeline takes the width; the rink keeps its own proportions */}
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
              <PlayerTimeline playerId={id} scope={scope} />
              <PlayerShotMap playerId={id} scope={scope} />
            </div>
          </>
        )}
        {!goalie && tab === 'stats' && (
          <>
            <PlayerSeasonCard playerId={id} scope={scope} />
            <PlayerSituations playerId={id} scope={scope} />
            <PlayerScoringTrend playerId={id} scope={scope} />
          </>
        )}
        {!goalie && tab === 'linemates' && (
          <>
            <PlayerLinemates playerId={id} scope={scope} />
            <PlayerWowy playerId={id} playerName={player.player_name} scope={scope} />
          </>
        )}
        {!goalie && tab === 'games' && <PlayerGameLog playerId={id} scope={scope} />}
      </Tabs>
    </div>
  )
}
