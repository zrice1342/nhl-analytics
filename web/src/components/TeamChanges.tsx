import { useQuery } from '@tanstack/react-query'
import { teamEventsQuery } from '../api/queries'
import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'
import ChangeList from './ChangeList'

/** the team page's "What changed": its best This Week changes from the last two weeks */
export default function TeamChanges({ teamId, scope }: { teamId: number; scope: Scope }) {
  const latest = useSeasons()[0].season
  const current = scope.gameType === 2 && scope.season === latest
  const { data: events } = useQuery({ ...teamEventsQuery(teamId, scope.season), enabled: current })
  if (!current || !events || events.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-slate-900">What changed lately</h2>
      <ChangeList events={events.slice(0, 5)} />
    </section>
  )
}
