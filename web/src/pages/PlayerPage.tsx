import { useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Player } from '../api/types'
import PlayerGameLog from '../components/PlayerGameLog'
import PlayerShotMap from '../components/PlayerShotMap'
import { useGameType } from '../hooks/useGameType'
import GameTypeToggle from '../components/GameTypeToggle'

export default function PlayerPage() {
  const { playerId } = useParams()
  const id = Number(playerId)
  const validId = Number.isInteger(id) && id > 0
  const [gameType, setGameType] = useGameType()
  const { data: player, error, isPending } = useQuery({
    queryKey: ['player', id],
    queryFn: ({ signal }) => getJson<Player>(`/players/${id}`, {}, signal),
    enabled: validId,
  })


  if (!validId || (error instanceof ApiError && error.status === 404)) {
    return <p className="text-gray-500">Player not found.</p>
  }
  if (error) return <p className="text-red-600">Failed to load player: {error.message}</p>
  if (isPending) return <p className="text-gray-500">Loading…</p>

  return (
    <>
    <header className="mb-6">
      <h1 className="text-2xl font-bold">
        {player.player_name}
        {player.sweater_number !== null && (
          <span className="ml-2 text-gray-400">#{player.sweater_number}</span>
        )}
      </h1>
      <p className="text-gray-600">
        {player.position} · {player.current_team_abbrev} · {player.first_game_date} to {player.last_game_date}
      </p>
    </header>
    <div className="mb-4">
      <GameTypeToggle value={gameType} onChange={setGameType} />
    </div>
    <PlayerShotMap playerId={id} gameType={gameType} />
    <PlayerGameLog playerId={id} gameType={gameType} />
    </>
  )
}
