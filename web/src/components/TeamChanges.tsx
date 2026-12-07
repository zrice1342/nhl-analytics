import { useQuery } from '@tanstack/react-query'
import { teamEventsQuery } from '../api/queries'
import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'
import ChangeCard from './ChangeCard'

/** the team page's "What changed": its best This Week cards from the last two weeks */
export default function TeamChanges({ teamId, scope }: { teamId: number; scope: Scope }) {
  const latest = useSeasons()[0].season
  const current = scope.gameType === 2 && scope.season === latest
  const { data: events } = useQuery({ ...teamEventsQuery(teamId, scope.season), enabled: current })
  if (!current || !events || events.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-slate-900">What changed lately</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {events.slice(0, 4).map((e) => (
          <ChangeCard key={e.event_id} event={e} />
        ))}
      </div>
    </section>
  )
}
