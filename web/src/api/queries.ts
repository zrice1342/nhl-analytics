// Query definitions used in more than one place. Sharing them keeps the cache keys
// identical, so a page's highlight cards and its table share one request.
import { queryOptions } from '@tanstack/react-query'
import { scopeParams } from '../hooks/useScope'
import { getJson } from './client'
import type { GoalieSeason, Player, Scope, SkaterLeaderboardPage, SkaterSort, TeamSeason } from './types'

export const playerQuery = (id: number) =>
  queryOptions({
    queryKey: ['player', id],
    queryFn: ({ signal }) => getJson<Player>(`/players/${id}`, {}, signal),
  })

export const goalieLeaderboardQuery = (scope: Scope) =>
  queryOptions({
    queryKey: ['leaderboard', 'goalies', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<GoalieSeason[]>('/leaderboards/goalies', scopeParams(scope), signal),
  })

export const teamLeaderboardQuery = (scope: Scope) =>
  queryOptions({
    queryKey: ['leaderboard', 'teams', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamSeason[]>('/leaderboards/teams', scopeParams(scope), signal),
  })

/** the top skater by one stat (a 1-row leaderboard page), optionally over a 5v5 minutes floor */
export const topSkaterQuery = (scope: Scope, sort: SkaterSort, minToiMinutes = 0) =>
  queryOptions({
    queryKey: ['leaderboard', 'skaters', 'top', scope.season, scope.gameType, sort, minToiMinutes],
    queryFn: ({ signal }) =>
      getJson<SkaterLeaderboardPage>(
        '/leaderboards/skaters',
        { ...scopeParams(scope), sort, order: 'desc', limit: 1, min_toi_5v5_minutes: minToiMinutes },
        signal,
      ),
  })
