import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { playerEventsQuery } from '../api/queries'
import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'
import { ChangeTag } from './ChangeCard'

/**
 * The top of a skater's overview: what's going on with him right now, as one sentence (his
 * biggest current change) and up to three tags linking to each current change. Only for the
 * newest season, and only while something is happening.
 */
export default function PlayerChanges({ playerId, scope }: { playerId: number; scope: Scope }) {
  const latest = useSeasons()[0].season
  const current = scope.season === latest && scope.gameType === 2
  const { data: events } = useQuery({ ...playerEventsQuery(playerId, scope.season), enabled: current })
  if (!current || !events) return null

  const active = events.filter((e) => e.state === 'active').sort((a, b) => b.score - a.score)
  if (active.length === 0) return null
  const [top] = active

  return (
    <section className="flex flex-col gap-3 rounded-xl bg-sky-50/60 p-4 ring-1 ring-sky-100 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-800">
        <span className="font-semibold text-slate-900">Lately: </span>
        {top.card_text}
      </p>
      <div className="flex flex-wrap gap-2">
        {active.slice(0, 3).map((e) => (
          <Link key={e.event_id} to={`/events/${e.event_id}`} className="rounded-full hover:opacity-80" title={e.card_text}>
            <ChangeTag event={e} />
          </Link>
        ))}
      </div>
    </section>
  )
}
