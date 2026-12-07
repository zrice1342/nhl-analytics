import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { PlayerGame, Scope } from '../api/types'
import { scopeParams } from '../hooks/useScope'
import Card from './Card'

// one sky hue, light -> dark with points; 0 is a quiet gray so streaks read as blocks of colour
const CELL: { min: number; label: string; className: string }[] = [
  { min: 3, label: '3+', className: 'bg-sky-800' },
  { min: 2, label: '2', className: 'bg-sky-600' },
  { min: 1, label: '1', className: 'bg-sky-300' },
  { min: 0, label: '0', className: 'bg-slate-200' },
]
const cellFor = (points: number) => CELL.find((c) => points >= c.min)!

/** Game-by-game points: streaks show up as runs of colour (the rolling line is in PlayerTimeline). */
export default function PlayerScoringTrend({ playerId, scope }: { playerId: number; scope: Scope }) {
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, scopeParams(scope), signal),
  })
  if (!games || games.length === 0) return null

  return (
    <Card title="Scoring streaks" subtitle="Each square is a game, shaded by points. Runs of colour are point streaks; gray runs are droughts.">
      <div className="flex flex-wrap gap-0.5" role="img" aria-label={`Points in each of ${games.length} games`}>
        {games.map((g) => (
          <span
            key={g.game_id}
            title={`${g.game_date} ${g.is_home ? 'vs' : '@'} ${g.opponent_abbrev}: ${g.goals} G, ${g.assists} A`}
            className={`h-3.5 w-3.5 rounded-[3px] ${cellFor(g.points).className}`}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
        Points
        {[...CELL].reverse().map((c) => (
          <span key={c.label} className="flex items-center gap-1">
            <span className={`inline-block h-2.5 w-2.5 rounded-[2px] ${c.className}`} />
            {c.label}
          </span>
        ))}
      </div>
    </Card>
  )
}
