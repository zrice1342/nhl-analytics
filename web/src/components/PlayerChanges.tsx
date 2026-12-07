import { useQuery } from '@tanstack/react-query'
import { playerEventsQuery } from '../api/queries'
import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'
import ChangeList from './ChangeList'

/**
 * The top of a skater's overview: what's going on with him right now, his current
 * changes (up to three) as This Week rows with their numbers. Only for the newest
 * season, and only while something is happening.
 */
export default function PlayerChanges({ playerId, scope }: { playerId: number; scope: Scope }) {
  const latest = useSeasons()[0].season
  const current = scope.season === latest && scope.gameType === 2
  const { data: events } = useQuery({ ...playerEventsQuery(playerId, scope.season), enabled: current })
  if (!current || !events) return null

  const active = events.filter((e) => e.state === 'active').sort((a, b) => b.score - a.score)
  if (active.length === 0) return null

  return (
    <section>
      <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-widest text-slate-500">Lately</h2>
      <ChangeList events={active.slice(0, 3)} byKind />
    </section>
  )
}
