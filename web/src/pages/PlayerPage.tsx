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
import PlayerScoringTrend from '../components/PlayerScoringTrend'
import PlayerGoalsXgChart from '../components/PlayerGoalsXgChart'
import PlayerSeasonCard from '../components/PlayerSeasonCard'
import PlayerSituations from '../components/PlayerSituations'
import PlayerShotMap from '../components/PlayerShotMap'
import PlayerXgfChart from '../components/PlayerXgfChart'
import Tabs from '../components/Tabs'
import { useScope, useScopeSearch } from '../hooks/useScope'
import { useTab } from '../hooks/useTab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'linemates', label: 'Linemates' },
  { id: 'games', label: 'Games' },
] as const
const TAB_IDS = TABS.map((t) => t.id)
type TabId = (typeof TAB_IDS)[number]
// goalies have no linemates or on-ice shot stats
const GOALIE_TABS: readonly { id: TabId; label: string }[] = TABS.filter((t) => t.id !== 'linemates')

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
  if (isPending) return <p className="text-slate-500">Loading…</p>

  const goalie = player.is_goalie
  const tabs = goalie ? GOALIE_TABS : TABS
  // ?tab=linemates on a goalie's page falls back to the overview
  const shownTab = tabs.some((t) => t.id === tab) ? tab : 'overview'

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={{ pathname: goalie ? '/goalies' : '/', search }}
          className="text-sm text-slate-500 hover:text-slate-900"
        >
          ← {goalie ? 'Goalies' : 'Skaters'}
        </Link>
        <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {player.full_name}
              {player.sweater_number !== null && (
                <span className="ml-2 font-normal text-slate-400">#{player.sweater_number}</span>
              )}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Link
                to={{ pathname: `/teams/${player.current_team_id}`, search }}
                title={`${player.current_team_abbrev} team stats and lines`}
                className="rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white hover:bg-sky-700"
              >
                {player.current_team_abbrev}
              </Link>
              <span className="rounded-md bg-slate-200 px-2 py-0.5 font-medium text-slate-700">{player.position}</span>
              <span className="text-slate-500">
                {player.first_game_date} to {player.last_game_date}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to={{ pathname: '/compare', search: `${search ? `${search}&` : '?'}p=${id}` }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Compare
            </Link>
            <ScopeControls />
          </div>
        </header>
      </div>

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
            <PlayerSeasonCard playerId={id} scope={scope} />
            <PlayerPercentiles playerId={id} scope={scope} />
            <PlayerSituations playerId={id} scope={scope} />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
              <PlayerShotMap playerId={id} scope={scope} />
              <PlayerXgfChart playerId={id} scope={scope} />
            </div>
            <PlayerScoringTrend playerId={id} scope={scope} />
            <PlayerGoalsXgChart playerId={id} scope={scope} />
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
