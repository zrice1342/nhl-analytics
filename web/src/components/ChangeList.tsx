import { Link } from 'react-router'
import type { ChangeEvent } from '../api/types'
import { hasRow } from '../changeRows'
import { changeTag, shortDate } from '../changes'
import { ChangeRow, LineCard, StreakRow } from './ChangeStrip'

/**
 * A short mixed list of changes (a team's or a player's): each as the This Week row for
 * its kind, so the numbers are always there next to the tag. Each row is drawn on its
 * metric's usual range, as the metrics differ.
 */
export default function ChangeList({ events, byKind = false }: { events: ChangeEvent[]; byKind?: boolean }) {
  // on a player's own page each row is named by the kind of change, not by him
  const name = (e: ChangeEvent) => (byKind ? `${changeTag(e).label} · ${shortDate(e.first_seen)}` : undefined)
  const lines = events.filter((e) => e.change_type === 'lines')
  const rows = events.filter((e) => e.change_type !== 'lines')
  return (
    <div className="space-y-3">
      {rows.length > 0 && (
        <div className="rounded-xl bg-white ring-1 ring-slate-200">
          {rows.map((e) =>
            e.change_type === 'streak' ? (
              <StreakRow key={e.event_id} e={e} name={name(e)} />
            ) : hasRow(e) ? (
              <div key={e.event_id}>
                {!byKind && (
                  <p className="px-4 pt-2.5 font-display text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                    {changeTag(e).label} · {shortDate(e.first_seen)}
                  </p>
                )}
                <ChangeRow e={e} narrow name={name(e)} ownPage={byKind} />
              </div>
            ) : (
              <p key={e.event_id} className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700 last:border-b-0">
                <span className="font-display text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  {changeTag(e).label} ·{' '}
                </span>
                {/* who it's about, except on his own page */}
                {!byKind && e.entity_type === 'player' ? (
                  <>
                    <Link to={`/players/${e.entity_id}`} className="font-semibold text-slate-900 hover:underline">
                      {e.entity_name}
                    </Link>{' '}
                    {/* "Has missed the last 3 games." reads on from his name */}
                    {e.card_text.replace(/^Has /, 'has ')}
                  </>
                ) : (
                  e.card_text
                )}
              </p>
            ),
          )}
        </div>
      )}
      {lines.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {lines.map((e) => (
            <LineCard key={e.event_id} e={e} />
          ))}
        </div>
      )}
    </div>
  )
}
