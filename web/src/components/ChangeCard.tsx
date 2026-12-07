import { Link } from 'react-router'
import type { ChangeEvent } from '../api/types'
import { TONE_ARROW, TONE_CLASSES, bigFigures, changeTag, rarityText, shortDate } from '../changes'
import { teamColors } from '../teams'
import TeamLogo from './TeamLogo'

/** the coloured tag on a change: "▲ More ice time" */
export function ChangeTag({ event, className = '' }: { event: Pick<ChangeEvent, 'change_type' | 'direction'>; className?: string }) {
  const { label, tone } = changeTag(event)
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${TONE_CLASSES[tone]} ${className}`}
    >
      {/* the arrow repeats the colour's meaning, so the tag never relies on colour alone */}
      <span aria-hidden className="text-[9px]">{TONE_ARROW[tone]}</span>
      {label}
    </span>
  )
}

/** before -> after in the display font, with what it measures underneath */
export function ChangeFigures({ event, large = false }: { event: ChangeEvent; large?: boolean }) {
  const figures = bigFigures(event)
  if (!figures) return null
  const size = large ? 'text-5xl' : 'text-3xl'
  return (
    <div>
      <div className={`flex items-baseline gap-2 font-display font-bold leading-none tabular-nums ${size}`}>
        {figures.before !== undefined && (
          <>
            <span className="text-slate-400">{figures.before}</span>
            <span className={`${large ? 'text-3xl' : 'text-xl'} text-slate-400`} aria-label="to">→</span>
          </>
        )}
        <span className="text-slate-900">{figures.after}</span>
      </div>
      <div className="mt-1 text-xs text-slate-500">{figures.unit}</div>
    </div>
  )
}

/** one card in the This Week feed and the team page's strip; links to the change's page */
export default function ChangeCard({ event }: { event: ChangeEvent }) {
  const abbrev = event.team_abbrev ?? ''
  const { accent } = teamColors(abbrev)
  const lines = event.change_type === 'lines' ? event.detail.lines_now_names : undefined
  const rarity = rarityText(event)

  return (
    <Link
      to={`/events/${event.event_id}`}
      className="group relative flex flex-col gap-3 overflow-hidden rounded-xl bg-white p-4 pl-5 shadow-sm ring-1 ring-slate-200 transition hover:shadow-md hover:ring-slate-300"
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} aria-hidden />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {abbrev && <TeamLogo abbrev={abbrev} className="h-6 w-6" />}
          <span className="truncate font-semibold text-slate-900 group-hover:underline">
            {event.entity_type === 'team' ? `${abbrev} team` : event.entity_name}
          </span>
        </div>
        <ChangeTag event={event} />
      </div>

      {lines ? (
        <div className="text-sm font-medium text-slate-900">{lines.join(' · ')}</div>
      ) : (
        <ChangeFigures event={event} />
      )}

      <p className="text-sm text-slate-700">{event.card_text}</p>

      <div className="mt-auto flex flex-wrap gap-x-2 text-xs text-slate-500">
        <span>{shortDate(event.first_seen)}</span>
        {rarity && (
          <>
            <span aria-hidden>·</span>
            <span>{rarity}</span>
          </>
        )}
        {event.state === 'ended' && (
          <>
            <span aria-hidden>·</span>
            <span>since ended</span>
          </>
        )}
      </div>
    </Link>
  )
}

export function ChangeCardSkeleton() {
  return <div className="h-48 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
}
