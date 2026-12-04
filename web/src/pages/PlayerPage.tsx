import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Player } from '../api/types'
import GameTypeToggle from '../components/GameTypeToggle'
import PlayerGameLog from '../components/PlayerGameLog'
import PlayerLinemates from '../components/PlayerLinemates'
import PlayerSeasonCard from '../components/PlayerSeasonCard'
import PlayerSituations from '../components/PlayerSituations'
import PlayerShotMap from '../components/PlayerShotMap'
import PlayerXgfChart from '../components/PlayerXgfChart'
import Tabs from '../components/Tabs'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'
import { useTab } from '../hooks/useTab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'linemates', label: 'Linemates' },
  { id: 'games', label: 'Games' },
] as const
const TAB_IDS = TABS.map((t) => t.id)

export default function PlayerPage() {
  const { playerId } = useParams()
  const id = Number(playerId)
  const validId = Number.isInteger(id) && id > 0
  const [gameType, setGameType] = useGameType()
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

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={{ pathname: '/', search: gameTypeSearch(gameType) }}
          className="text-sm text-slate-500 hover:text-slate-900"
        >
          ← Skaters
        </Link>
        <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {player.player_name}
              {player.sweater_number !== null && (
                <span className="ml-2 font-normal text-slate-400">#{player.sweater_number}</span>
              )}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Link
                to={{ pathname: `/teams/${player.current_team_id}`, search: gameTypeSearch(gameType) }}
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
          <GameTypeToggle value={gameType} onChange={setGameType} />
        </header>
      </div>

      <Tabs tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'overview' && (
          <>
            <PlayerSeasonCard playerId={id} gameType={gameType} />
            <PlayerSituations playerId={id} gameType={gameType} />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
              <PlayerShotMap playerId={id} gameType={gameType} />
              <PlayerXgfChart playerId={id} gameType={gameType} />
            </div>
          </>
        )}
        {tab === 'linemates' && <PlayerLinemates playerId={id} gameType={gameType} />}
        {tab === 'games' && <PlayerGameLog playerId={id} gameType={gameType} />}
      </Tabs>
    </div>
  )
}
