import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, UnitSeason } from '../api/types'
import { scopeParams } from '../hooks/useScope'

/** a team's lines, pairs and special-teams units with at least minToi minutes together */
export function useUnits(teamId: number, scope: Scope, minToi: number) {
  return useQuery({
    queryKey: ['team', teamId, 'lines', scope.season, scope.gameType, minToi],
    queryFn: ({ signal }) =>
      getJson<UnitSeason[]>(`/teams/${teamId}/lines`, { ...scopeParams(scope), min_toi_minutes: minToi }, signal),
    placeholderData: keepPreviousData,
  })
}
