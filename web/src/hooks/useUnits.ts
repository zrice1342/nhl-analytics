import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, UnitSeason } from '../api/types'

/** a team's lines, pairs and special-teams units with at least minToi minutes together */
export function useUnits(teamId: number, gameType: GameType, minToi: number) {
  return useQuery({
    queryKey: ['team', teamId, 'lines', gameType, minToi],
    queryFn: ({ signal }) =>
      getJson<UnitSeason[]>(`/teams/${teamId}/lines`, { game_type: gameType, min_toi_minutes: minToi }, signal),
    placeholderData: keepPreviousData,
  })
}
