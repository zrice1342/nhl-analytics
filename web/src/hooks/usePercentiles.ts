import { queryOptions, useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Percentiles, Scope } from '../api/types'
import { scopeParams } from '../hooks/useScope'

/** query options for one player's percentiles: shared by usePercentiles and Compare's useQueries */
export const percentilesQuery = (playerId: number, scope: Scope) =>
  queryOptions({
    queryKey: ['player', playerId, 'percentiles', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<Percentiles>(`/players/${playerId}/percentiles`, scopeParams(scope), signal),
    // 404 = no games of this type; not worth retrying
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  })

export function usePercentiles(playerId: number, scope: Scope, enabled = true) {
  return useQuery({ ...percentilesQuery(playerId, scope), enabled: enabled && playerId > 0 })
}
