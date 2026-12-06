import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { playerQuery } from '../api/queries'
import { useScopeSearch } from '../hooks/useScope'
import { teamColors } from '../teams'
import Headshot from './Headshot'
import TeamLogo from './TeamLogo'

interface HighlightCardProps {
  /** what the card shows, e.g. "Points leader" */
  label: string
  value: string
  /** small text under the value, e.g. "in 31 games" */
  note?: string
  name: string
  /** first team of "BOS/COL" is the one shown */
  team: string
  /** a player card shows his headshot; a team card shows the logo */
  playerId?: number
  teamId?: number
}

/** one glassy stat card for the dark page header: who leads in what, with photo or logo */
export default function HighlightCard({ label, value, note, name, team, playerId, teamId }: HighlightCardProps) {
  const search = useScopeSearch()
  const abbrev = team.split('/').at(-1) ?? team
  const { color, accent } = teamColors(abbrev)
  // the leaderboard rows have no photo; the player lookup is cached app-wide
  const { data: player } = useQuery({ ...playerQuery(playerId ?? 0), enabled: playerId !== undefined })
  const to = playerId !== undefined ? `/players/${playerId}` : `/teams/${teamId}`

  return (
    <Link
      to={{ pathname: to, search }}
      className="group relative flex h-[5.75rem] min-w-[17rem] snap-start items-center gap-3 overflow-hidden rounded-xl sm:min-w-0 bg-white/[0.06] p-3 ring-1 ring-white/10 backdrop-blur transition hover:bg-white/[0.11] hover:ring-white/25"
    >
      {/* the team's colour as a thin left edge */}
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} aria-hidden />
      {playerId !== undefined ? (
        <Headshot url={player?.headshot_url} name={name} color={color} className="ml-1 h-12 w-12" />
      ) : (
        <span className="ml-1 flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
          <TeamLogo abbrev={abbrev} dark className="h-9 w-9" />
        </span>
      )}
      {/* label, then who, then the number with its context beside it: the name gets the
          card's full width, so five cards fit across a laptop screen */}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-300">{label}</span>
        <span className="flex items-center gap-1.5 font-medium text-white group-hover:underline">
          {playerId !== undefined && <TeamLogo abbrev={abbrev} dark className="h-4 w-4" />}
          <span className="truncate">{name}</span>
        </span>
        <span className="mt-0.5 flex items-baseline gap-2">
          <span className="font-display text-3xl font-bold leading-none tabular-nums text-white">{value}</span>
          {/* one line, always: a wrapping note would make this card taller than its row */}
          {note && (
            <span title={note} className="min-w-0 truncate text-xs text-slate-400">
              {note}
            </span>
          )}
        </span>
      </span>
    </Link>
  )
}

/** placeholder while the cards' data loads, so the header doesn't jump */
export function HighlightSkeleton() {
  return <div className="h-[5.75rem] min-w-[17rem] animate-pulse rounded-xl bg-white/[0.06] ring-1 ring-white/10 sm:min-w-0" />
}
