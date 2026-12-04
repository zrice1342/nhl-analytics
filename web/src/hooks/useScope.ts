import { useSearchParams } from 'react-router'
import type { GameType, Scope } from '../api/types'
import { useSeasons } from '../seasons'

/**
 * Which season and game type the page shows, kept in the URL (?season=20242025,
 * ?type=playoffs) so views are shareable. No ?season = the newest season, so links
 * stay short and "latest" keeps meaning latest when a new season arrives.
 */
export function useScope() {
  const seasons = useSeasons()
  const latest = seasons[0].season
  const [params, setParams] = useSearchParams()

  const requested = Number(params.get('season'))
  const season = seasons.some((s) => s.season === requested) ? requested : latest
  const gameType: GameType = params.get('type') === 'playoffs' ? 3 : 2
  const scope: Scope = { season, gameType }

  function setScope(next: Partial<Scope>) {
    const s = next.season ?? season
    const t = next.gameType ?? gameType
    setParams(
      (p) => {
        if (s === latest) p.delete('season')
        else p.set('season', String(s))
        if (t === 3) p.set('type', 'playoffs')
        else p.delete('type')
        return p
      },
      { replace: true },
    )
  }

  return { scope, setScope, seasons }
}

/** query string that carries season + game type across links (e.g. leaderboard -> player) */
export function useScopeSearch() {
  const [params] = useSearchParams()
  const carried = new URLSearchParams()
  for (const key of ['season', 'type']) {
    const value = params.get(key)
    if (value) carried.set(key, value)
  }
  const search = carried.toString()
  return search ? `?${search}` : ''
}

/** the API's query parameters for a scope */
export const scopeParams = (scope: Scope) => ({ season: scope.season, game_type: scope.gameType })
