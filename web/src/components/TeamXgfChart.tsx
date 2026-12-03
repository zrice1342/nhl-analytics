import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, TeamGame } from '../api/types'
import Card from './Card'
import XgfTrendChart from './XgfTrendChart'

// 82 games: 10 smooths single-game noise but still shows streaks; a playoff run is 4-26 games
const windowFor = (gameType: GameType) => (gameType === 3 ? 4 : 10)

export default function TeamXgfChart({ teamId, gameType }: { teamId: number; gameType: GameType }) {
  // same queryKey as TeamGameLog: React Query shares the response, so switching tabs costs no request
  const { data: games } = useQuery({
    queryKey: ['team', teamId, 'games', gameType],
    queryFn: ({ signal }) => getJson<TeamGame[]>(`/teams/${teamId}/games`, { game_type: gameType }, signal),
  })
  if (!games || games.length === 0) return null

  const window = windowFor(gameType)
  return (
    <Card title="5v5 xGF% trend" subtitle={`Rolling ${window}-game share of 5v5 expected goals; 50% is even`}>
      <XgfTrendChart
        points={games.map((g) => ({ date: g.game_date, xgf: g.xgf_5v5, xga: g.xga_5v5 }))}
        window={window}
      />
    </Card>
  )
}
