import { useSearchParams } from 'react-router'
import type { GameType } from '../api/types'

export function useGameType() {
  const [searchParams, setSearchParams] = useSearchParams()
  const gameType: GameType = searchParams.get('type') === 'playoffs' ? 3 : 2

  const setGameType = (next: GameType) =>
    setSearchParams(
      (params) => {
        if (next === 3) params.set('type', 'playoffs')
        else params.delete('type')
        return params
      },
      { replace: true },
    )

  return [gameType, setGameType] as const
}
/** query string that carries the game type across links, e.g. leaderboard -> player page */
export const gameTypeSearch = (gameType: GameType) => (gameType === 3 ? '?type=playoffs' : '')
