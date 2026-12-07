// Query definitions used in more than one place. Sharing them keeps the cache keys
// identical, so a page's highlight cards and its table share one request.
import { queryOptions } from '@tanstack/react-query'
import { scopeParams } from '../hooks/useScope'
import { getJson } from './client'
import type { ChangeEvent, ChangeEventPage, GoalieSeason, Player, Scope, ScoringBreakdown, SkaterLeaderboardPage, SkaterSort, TeamSeason } from './types'

export const playerQuery = (id: number) =>
  queryOptions({
    queryKey: ['player', id],
    queryFn: ({ signal }) => getJson<Player>(`/players/${id}`, {}, signal),
  })

/** both baselines of a player's regular-season scoring breakdown */
export const breakdownQuery = (id: number, season: number) =>
  queryOptions({
    queryKey: ['player', id, 'breakdown', season],
    queryFn: ({ signal }) => getJson<ScoringBreakdown[]>(`/players/${id}/breakdown`, { season }, signal),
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

/** the This Week feed: shown cards from the last `days` days, best first */
export const feedQuery = (season: number, days = 7) =>
  queryOptions({
    queryKey: ['feed', season, days],
    queryFn: ({ signal }) => getJson<ChangeEvent[]>('/feed', { season, days, limit: 200 }, signal),
  })

export const eventQuery = (eventId: string) =>
  queryOptions({
    queryKey: ['feed', 'event', eventId],
    queryFn: ({ signal }) => getJson<ChangeEventPage>(`/feed/events/${encodeURIComponent(eventId)}`, {}, signal),
  })

/** every change announced for a player this season, newest first */
export const playerEventsQuery = (playerId: number, season: number) =>
  queryOptions({
    queryKey: ['feed', 'player', playerId, season],
    queryFn: ({ signal }) => getJson<ChangeEvent[]>(`/feed/players/${playerId}`, { season }, signal),
  })

/** shown cards about a team and its players from the last two weeks */
export const teamEventsQuery = (teamId: number, season: number) =>
  queryOptions({
    queryKey: ['feed', 'team', teamId, season],
    queryFn: ({ signal }) => getJson<ChangeEvent[]>(`/feed/teams/${teamId}`, { season }, signal),
  })
