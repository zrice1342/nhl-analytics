import { Link } from 'react-router'
import type { ChangeEvent } from '../api/types'
import { type StripScale, hasRow, rowValues, soloScale, topPct } from '../changeRows'
import { shortDate } from '../changes'
import { teamColors } from '../teams'

const who = (e: ChangeEvent) => (e.entity_type === 'team' ? `${e.team_abbrev ?? ''} team` : e.entity_name)
const entityLink = (e: ChangeEvent) => (e.entity_type === 'team' ? `/teams/${e.team_id}` : `/players/${e.entity_id}`)

// team, name, track, change, date: on a phone the track drops to its own line
const ROW =
  'grid grid-cols-[2.75rem_minmax(0,1fr)_4.5rem] items-center gap-x-3 px-4 sm:grid-cols-[2.75rem_minmax(8rem,12rem)_minmax(0,1fr)_4.5rem_6.5rem]'
const ROW_NARROW = 'grid grid-cols-[2.75rem_minmax(0,1fr)_4rem] items-center gap-x-3 px-4 md:grid-cols-[2.75rem_minmax(6rem,8.5rem)_minmax(0,1fr)_4rem]'
// on a player's own page the name column holds the kind and date ("Playing better · Dec 3")
const ROW_OWN = 'grid grid-cols-[2.75rem_minmax(0,1fr)_4rem] items-center gap-x-3 px-4 md:grid-cols-[2.75rem_minmax(6rem,13rem)_minmax(0,1fr)_4rem]'

/** the team abbreviation with a bar in its colour */
export function TeamMark({ abbrev, className = 'text-slate-500' }: { abbrev: string | null; className?: string }) {
  return (
    <span
      className={`border-l-[3px] pl-2 font-display text-xs font-semibold tracking-wider ${className}`}
      style={{ borderColor: teamColors(abbrev ?? undefined).color }}
    >
      {abbrev}
    </span>
  )
}

function Track({ e, scale }: { e: ChangeEvent; scale: StripScale }) {
  const r = rowValues(e)
  const x = (v: number) => Math.max(0, Math.min(100, ((v - scale.lo) / (scale.hi - scale.lo || 1)) * 100))
  const a = x(r.from)
  const b = x(r.to)
  const showFrom = r.fromLabel !== ''
  return (
    <div className="relative h-12" aria-hidden>
      {scale.ticks.map((t) => (
        <span key={t} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: `${x(t)}%` }} />
      ))}
      <div className="absolute top-[23px] h-[3px] rounded-full" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%`, background: r.color }} />
      {showFrom && (
        <>
          <span className="absolute top-1 -translate-x-1/2 whitespace-nowrap font-display text-xs font-semibold tabular-nums text-slate-500" style={{ left: `${a}%` }}>
            {r.fromLabel}
          </span>
          <span className="absolute top-[24.5px] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-400 bg-white" style={{ left: `${a}%` }} />
        </>
      )}
      <span className="absolute top-0.5 -translate-x-1/2 whitespace-nowrap font-display text-sm font-bold tabular-nums text-slate-900" style={{ left: `${b}%` }}>
        {r.toLabel}
      </span>
      <span className="absolute top-[24.5px] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${b}%`, background: r.color }} />
    </div>
  )
}

/**
 * One change as a row: team, who, the before (hollow) and now (solid) dots on the
 * metric's axis, the change, and when. Opens to the full sentence and links onward.
 */
export function ChangeRow({
  e,
  scale,
  narrow = false,
  name,
  ownPage = false,
}: {
  e: ChangeEvent
  scale?: StripScale
  narrow?: boolean
  /** what the row is called; default: who it is about (the player page passes the change's kind) */
  name?: string
  /** shown on the page of the player or team it's about: no link back to that page */
  ownPage?: boolean
}) {
  const r = rowValues(e)
  const top = topPct(e)
  return (
    <details className="group border-b border-slate-100 last:border-b-0">
      <summary className={`${ownPage ? ROW_OWN : narrow ? ROW_NARROW : ROW} min-h-12 cursor-pointer list-none py-1 hover:bg-slate-50 group-open:bg-slate-50 [&::-webkit-details-marker]:hidden`}>
        <TeamMark abbrev={e.team_abbrev} />
        <span className="truncate font-semibold text-slate-900">{name ?? who(e)}</span>
        <div className={`order-last col-span-3 ${narrow ? 'md:order-none md:col-span-1' : 'sm:order-none sm:col-span-1'}`}>
          <Track e={e} scale={scale ?? soloScale(e)} />
        </div>
        <span className="text-right font-display text-lg font-bold tabular-nums" style={{ color: r.color }}>
          {r.delta}
        </span>
        {!narrow && (
          <span className="hidden whitespace-nowrap text-right text-xs text-slate-400 sm:block">
            {shortDate(e.first_seen)}
            {top !== null && (
              <>
                {' · '}
                <b className="font-semibold text-slate-500">Top {top}%</b>
              </>
            )}
          </span>
        )}
      </summary>
      <div className="px-4 pb-3 pt-1 text-sm text-slate-600 sm:pl-[4.5rem]">
        {e.card_text}{' '}
        <Link to={`/events/${e.event_id}`} className="ml-1 font-semibold text-[#2f6fc6] hover:underline">
          More on this →
        </Link>
        {!ownPage && (
          <Link to={entityLink(e)} className="ml-3 font-semibold text-[#2f6fc6] hover:underline">
            {e.entity_type === 'team' ? 'Team page →' : 'Player page →'}
          </Link>
        )}
      </div>
    </details>
  )
}

/** rows of one metric on one shared axis, with its ticks along the top */
export function ChangeStrip({ events, scale, narrow = false }: { events: ChangeEvent[]; scale: StripScale; narrow?: boolean }) {
  const x = (v: number) => ((v - scale.lo) / (scale.hi - scale.lo || 1)) * 100
  return (
    <div className="rounded-xl bg-white ring-1 ring-slate-200">
      <div className={`${narrow ? ROW_NARROW : ROW} h-8 border-b border-slate-200`}>
        <span className="col-span-2 font-display text-[11px] font-semibold uppercase tracking-widest text-slate-400">{scale.label}</span>
        <div className={`relative h-full ${narrow ? 'max-md:col-span-3 max-md:hidden' : 'max-sm:hidden'}`}>
          {scale.ticks.map((t) => (
            <span
              key={t}
              className="absolute top-2 -translate-x-1/2 font-display text-[11px] font-semibold tabular-nums tracking-wide text-slate-400"
              style={{ left: `${x(t)}%` }}
            >
              {scale.fmt(t)}
            </span>
          ))}
        </div>
      </div>
      {events.filter(hasRow).map((e) => (
        <ChangeRow key={e.event_id} e={e} scale={scale} narrow={narrow} />
      ))}
    </div>
  )
}

/** a point streak as one square per game */
export function StreakRow({ e, name }: { e: ChangeEvent; name?: string }) {
  const n = Math.round(e.after ?? 0)
  return (
    <details className="group border-b border-slate-100 last:border-b-0">
      <summary className="grid min-h-12 cursor-pointer list-none grid-cols-[2.75rem_minmax(0,1fr)_auto_2rem] items-center gap-x-3 px-4 hover:bg-slate-50 group-open:bg-slate-50 [&::-webkit-details-marker]:hidden">
        <TeamMark abbrev={e.team_abbrev} />
        <span className="truncate font-semibold text-slate-900">{name ?? e.entity_name}</span>
        <span className="flex gap-[3px]" aria-label={`${n} games`}>
          {Array.from({ length: Math.min(n, 15) }, (_, i) => (
            <i key={i} className="h-[11px] w-[11px] rounded-[2px] bg-slate-900" />
          ))}
        </span>
        <span className="text-right font-display text-lg font-bold tabular-nums">{n}</span>
      </summary>
      <div className="px-4 pb-3 pt-1 text-sm text-slate-600">
        {e.card_text}{' '}
        <Link to={`/players/${e.entity_id}`} className="ml-1 font-semibold text-[#2f6fc6] hover:underline">
          Player page →
        </Link>
      </div>
    </details>
  )
}

/** a new top line: the three forwards, the one who came in marked, who went out below */
export function LineCard({ e }: { e: ChangeEvent }) {
  const now = e.detail.lines_now ?? []
  const before = e.detail.lines_before ?? []
  const nowNames = e.detail.lines_now_names ?? []
  const beforeNames = e.detail.lines_before_names ?? []
  const short = (name: string) => name.replace(/^(\S)\S*\s+/, '$1. ')
  const outNames = before.map((id, i) => (now.includes(id) ? null : beforeNames[i])).filter(Boolean) as string[]
  const inNames = now.map((id, i) => (before.includes(id) ? null : nowNames[i])).filter(Boolean) as string[]
  return (
    <Link to={`/events/${e.event_id}`} className="block rounded-xl bg-white px-4 py-3.5 ring-1 ring-slate-200 transition hover:shadow-md hover:ring-slate-300">
      <div className="mb-2.5 flex items-center justify-between">
        <TeamMark abbrev={e.team_abbrev} />
        <span className="text-xs text-slate-400">{shortDate(e.first_seen)}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {now.map((id, i) => {
          const isNew = !before.includes(id)
          return (
            <span
              key={id}
              className={`truncate rounded-md border px-1 py-1.5 text-center text-[12.5px] font-semibold ${
                isNew ? 'border-[#2f6fc6] bg-[#2f6fc6]/5' : 'border-slate-200'
              }`}
            >
              {short(nowNames[i] ?? String(id))}
            </span>
          )
        })}
      </div>
      {(inNames.length > 0 || outNames.length > 0) && (
        <p className="mt-2 text-xs text-slate-400">
          In: <span className="font-semibold text-[#2f6fc6]">{inNames.map(short).join(', ')}</span>
          {outNames.length > 0 && (
            <>
              {' · '}Out: <s className="text-slate-500">{outNames.map(short).join(', ')}</s>
            </>
          )}
        </p>
      )}
    </Link>
  )
}
