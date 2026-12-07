import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { eventQuery, playerEventsQuery, playerQuery } from '../api/queries'
import type { ChangeEvent } from '../api/types'
import { changeTag, isRated, rarityText, shortDate } from '../changes'
import Card from '../components/Card'
import { ChangeFigures, ChangeTag } from '../components/ChangeCard'
import ChangeSparkline from '../components/ChangeSparkline'
import DownloadCard from '../components/DownloadCard'
import Headshot from '../components/Headshot'
import PageHero from '../components/PageHero'
import PageSkeleton from '../components/PageSkeleton'
import TeamLogo from '../components/TeamLogo'
import { teamColors } from '../teams'

/** one change: the share-card view of it, with the line behind it and links onward */
export default function EventPage() {
  const { eventId = '' } = useParams()
  const { data: event, error, isPending } = useQuery(eventQuery(eventId))
  const isPlayer = event?.entity_type === 'player'
  const { data: player } = useQuery({ ...playerQuery(event?.entity_id ?? 0), enabled: isPlayer })

  if (error instanceof ApiError && error.status === 404) {
    return <p className="text-slate-500">This change isn&rsquo;t in the feed (it may be from an earlier season).</p>
  }
  if (error) return <p className="text-red-600">Failed to load this change: {error.message}</p>
  if (isPending) return <PageSkeleton />

  const abbrev = event.team_abbrev ?? ''
  const { color, accent } = teamColors(abbrev)
  // 5v5-play sentences already end with how rare the swing is
  const rarity = event.card_text.includes('bigger swing') ? null : rarityText(event)
  const entityLink = isPlayer ? `/players/${event.entity_id}` : `/teams/${event.team_id}`

  return (
    <div className="space-y-6">
      <PageHero
        accent={accent}
        back={
          <Link to="/" className="hover:text-white">
            ← This Week
          </Link>
        }
        media={
          isPlayer ? (
            <Headshot url={player?.headshot_url} name={event.entity_name} color={color} className="h-24 w-24 ring-4 sm:h-28 sm:w-28" />
          ) : (
            <span className="flex h-24 w-24 items-center justify-center rounded-full bg-white/10 sm:h-28 sm:w-28">
              <TeamLogo abbrev={abbrev} dark className="h-16 w-16 sm:h-20 sm:w-20" />
            </span>
          )
        }
        eyebrow={`${changeTag(event).label} · ${shortDate(event.first_seen)}`}
        title={isPlayer ? event.entity_name : `${abbrev} team`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {abbrev && (
              <Link
                to={`/teams/${event.team_id}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-0.5 font-medium text-white ring-1 ring-white/15 hover:bg-white/20"
              >
                <TeamLogo abbrev={abbrev} dark className="h-5 w-5" />
                {abbrev}
              </Link>
            )}
            {event.window_start && isRated(event) && (
              <span>
                Games {shortDate(event.window_start)} to {shortDate(event.first_seen)}
              </span>
            )}
          </span>
        }
        actions={
          <Link
            to={entityLink}
            className="rounded-lg bg-white/10 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/20 hover:bg-white/20"
          >
            {isPlayer ? 'Player page' : 'Team page'} →
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card
          title={<ChangeTag event={event} />}
          actions={<DownloadCard kind="event" id={event.event_id} available={event.has_card} />}
        >
          <div className="space-y-4">
            {event.change_type !== 'lines' && <ChangeFigures event={event} large />}
            <p className="text-slate-800">{event.card_text}</p>
            {rarity && <p className="text-sm text-slate-500">{rarity} by similar players.</p>}
            <StateLine event={event} />
            <Coincides event={event} />
          </div>
        </Card>

        {event.change_type === 'lines' ? <LinesCard event={event} /> : <TrendCard event={event} />}
      </div>

      {isPlayer && <OtherChanges event={event} />}
    </div>
  )
}

function StateLine({ event }: { event: ChangeEvent }) {
  if (event.state === 'active') {
    return <p className="text-sm text-slate-500">Still going as of {shortDate(event.last_seen)}.</p>
  }
  if (event.state === 'grown') {
    return <p className="text-sm text-slate-500">It grew bigger after this: see his newer cards below.</p>
  }
  return <p className="text-sm text-slate-500">Ended {event.ended ? shortDate(event.ended) : ''}.</p>
}

/** other changes the same player had that day, shown on this one card in the feed */
function Coincides({ event }: { event: ChangeEvent }) {
  const ids = event.detail.coincides_ids ?? []
  const phrases = event.detail.coincides ?? []
  if (ids.length === 0) return null
  return (
    <div className="border-t border-slate-100 pt-3 text-sm">
      <span className="text-slate-500">Same day: </span>
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ', '}
          <Link to={`/events/${id}`} className="font-medium text-sky-700 hover:underline">
            {phrases[i] ?? 'another change'}
          </Link>
        </span>
      ))}
    </div>
  )
}

function TrendCard({ event }: { event: ChangeEvent }) {
  const hasSeries = (event.detail.series ?? []).length >= 3
  return (
    <Card title="The last 10 games, game by game" subtitle={hasSeries ? undefined : 'Not enough games with NHL shift data to draw the line yet.'}>
      <ChangeSparkline event={event} height={260} />
    </Card>
  )
}

function LinesCard({ event }: { event: ChangeEvent }) {
  const now = event.detail.lines_now ?? []
  const before = event.detail.lines_before ?? []
  const nowNames = event.detail.lines_now_names ?? []
  const beforeNames = event.detail.lines_before_names ?? []
  const group = (title: string, ids: number[], names: string[], other: number[]) => (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</h3>
      <ul className="space-y-1">
        {ids.map((id, i) => (
          <li key={id} className="flex items-center gap-2">
            <Link to={`/players/${id}`} className="font-medium text-slate-900 hover:underline">
              {names[i] ?? id}
            </Link>
            {!other.includes(id) && (
              <span className="rounded bg-sky-50 px-1.5 text-[11px] font-semibold uppercase text-sky-800 ring-1 ring-sky-200">
                {title === 'Now' ? 'In' : 'Out'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <Card title="Top line by 5v5 ice time" subtitle="The three forwards who played the most 5v5 minutes together, last 5 games vs the 10 before.">
      <div className="grid gap-6 sm:grid-cols-2">
        {group('Now', now, nowNames, before)}
        {group('Before', before, beforeNames, now)}
      </div>
    </Card>
  )
}

function OtherChanges({ event }: { event: ChangeEvent }) {
  const { data: events } = useQuery(playerEventsQuery(event.entity_id, event.season))
  const others = (events ?? []).filter((e) => e.event_id !== event.event_id)
  if (others.length === 0) return null
  return (
    <Card title={`${event.entity_name}'s other changes this season`} flush>
      <ul className="divide-y divide-slate-100">
        {others.map((e) => (
          <li key={e.event_id}>
            <Link to={`/events/${e.event_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-slate-50">
              <span className="w-14 shrink-0 text-xs tabular-nums text-slate-500">{shortDate(e.first_seen)}</span>
              <ChangeTag event={e} />
              <span className="min-w-0 flex-1 text-sm text-slate-700">{e.card_text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
