import { useQuery } from '@tanstack/react-query'
import { ApiError, getJson } from '../api/client'
import type { Percentiles, Scope } from '../api/types'
import { scopeParams } from '../hooks/useScope'

export function usePercentiles(playerId: number, scope: Scope, enabled = true) {
  return useQuery({
    queryKey: ['player', playerId, 'percentiles', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<Percentiles>(`/players/${playerId}/percentiles`, scopeParams(scope), signal),
    enabled: enabled && playerId > 0,
    // 404 = no games of this type; not worth retrying
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  })
}
