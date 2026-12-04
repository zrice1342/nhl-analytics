import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { GameType, Percentiles } from '../api/types'

export function usePercentiles(playerId: number, gameType: GameType, enabled = true) {
  return useQuery({
    queryKey: ['player', playerId, 'percentiles', gameType],
    queryFn: ({ signal }) => getJson<Percentiles>(`/players/${playerId}/percentiles`, { game_type: gameType }, signal),
    enabled: enabled && playerId > 0,
    // 404 = no games of this type; not worth retrying
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  })
}
