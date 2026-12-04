// The seasons the API has data for, loaded once at startup (SeasonsProvider) so every
// page has a concrete default season: the newest one.
import { createContext, useContext } from 'react'
import type { SeasonInfo } from './api/types'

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
