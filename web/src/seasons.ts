// The seasons the API has data for, loaded once at startup (SeasonsProvider) so every
// page has a concrete default season: the newest one.
import { createContext, useContext } from 'react'
import type { Scope, SeasonInfo } from './api/types'

export const SeasonsContext = createContext<SeasonInfo[] | null>(null)

/** newest first; never empty inside SeasonsProvider */
export function useSeasons(): SeasonInfo[] {
  const seasons = useContext(SeasonsContext)
  if (!seasons) throw new Error('useSeasons must be used inside SeasonsProvider')
  return seasons
}

/** 20242025 -> "2024–25" */
export const seasonLabel = (season: number) =>
  `${Math.floor(season / 10000)}–${String(season % 100).padStart(2, '0')}`

// Sample-size floors (min TOI, min GP) are set for a full 82-game season.
const FULL_SEASON_GAMES = 82

/**
 * How far along the regular season is: 1 when finished, about 0.38 after 31 games.
 * Playoff floors are already small, so they never scale (always 1). Same rule as the API.
 */
export function seasonProgress(seasons: SeasonInfo[], scope: Scope): number {
  if (scope.gameType !== 2) return 1
  // missing count (e.g. an older API still deploying) -> full-season floors, never NaN
  const games = seasons.find((s) => s.season === scope.season)?.regular_games
  return games ? Math.min(1, games / FULL_SEASON_GAMES) : 1
}

/** a full-season floor scaled to the season so far, rounded to a whole `step` (at least one) */
export const scaledFloor = (full: number, progress: number, step = 1) =>
  Math.max(step, Math.round((full * progress) / step) * step)

/** default minimum games for goalie tables and charts: 25 of a full season, 5 in the playoffs */
export const defaultGoalieMinGp = (seasons: SeasonInfo[], scope: Scope) =>
  scope.gameType === 3 ? 5 : scaledFloor(25, seasonProgress(seasons, scope))
