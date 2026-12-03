import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerGame } from '../api/types'
import Card from './Card'
import XgfTrendChart from './XgfTrendChart'

const WINDOW = 5

export default function PlayerXgfChart({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, { game_type: gameType }, signal),
  })
  if (!games) return null

  // games without NHL shift data have null on-ice values: roll over the rest
  const points = games.flatMap((g) =>
    g.xgf_5v5 === null || g.xga_5v5 === null ? [] : [{ date: g.game_date, xgf: g.xgf_5v5, xga: g.xga_5v5 }],
  )

  return (
    <Card
      title="5v5 xGF% trend"
      subtitle={`Rolling ${WINDOW}-game share of expected goals while on the ice; 50% is even`}
    >
      <XgfTrendChart points={points} window={WINDOW} height={280} />
    </Card>
  )
}
