import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { feedQuery, teamLeaderboardQuery } from '../api/queries'
import type { ChangeType } from '../api/types'
import { CHANGE_FILTERS } from '../changes'
import ChangeCard, { ChangeCardSkeleton } from '../components/ChangeCard'
import { SkaterHighlights } from '../components/Highlights'
import PageHero from '../components/PageHero'
import { useSeasons, seasonLabel } from '../seasons'

const TEAM_KEY = 'feed.team'

// localStorage can throw (Safari private mode, storage disabled): the filter just won't stick
function loadTeam(): number | null {
  try {
    const v = Number(localStorage.getItem(TEAM_KEY))
    return Number.isInteger(v) && v > 0 ? v : null
  } catch {
    return null
  }
}
function saveTeam(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(TEAM_KEY)
    else localStorage.setItem(TEAM_KEY, String(id))
  } catch {
    // ignore
  }
}

/**
 * The home page: what changed around the league this week. Each card is a swing over a
 * player's or team's last 10 games that is rarer than 95% of past 10-game swings, or a
 * concrete event (new line, bigger role, a streak, missed games).
 */
export default function FeedPage() {
  const [searchParams] = useSearchParams()
  // the skater leaderboard used to live here: keep old ?tab= links working
  if (searchParams.has('tab')) return <Navigate to={{ pathname: '/skaters', search: `?${searchParams}` }} replace />
  return <Feed />
}

function Feed() {
  const season = useSeasons()[0].season
  const [teamId, setTeamId] = useState<number | null>(loadTeam)
  const [type, setType] = useState<ChangeType | 'all'>('all')
  const { data: events, error, isPending } = useQuery(feedQuery(season))
  const { data: teams } = useQuery(teamLeaderboardQuery({ season, gameType: 2 }))

  const shown = (events ?? []).filter(
    (e) => (teamId === null || e.team_id === teamId) && (type === 'all' || e.change_type === type),
  )
  const sortedTeams = [...(teams ?? [])].sort((a, b) => a.team_name.localeCompare(b.team_name))

  function chooseTeam(value: string) {
    const id = value === '' ? null : Number(value)
    setTeamId(id)
    saveTeam(id)
  }

  return (
    <>
      <PageHero
        eyebrow={`${seasonLabel(season)} · last 7 days`}
        title="This Week"
        subtitle={
          <>
            Who&rsquo;s playing more, who&rsquo;s on a new line, who&rsquo;s hot and who&rsquo;s cold. Every card is
            a change over the last 10 games bigger than 95% of 10-game swings by similar players.
          </>
        }
        actions={
          <Link
            to="/skaters"
            className="rounded-lg bg-white/10 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/20 hover:bg-white/20"
          >
            All skaters →
          </Link>
        }
      >
        <SkaterHighlights />
      </PageHero>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="sr-only sm:not-sr-only">Team</span>
          <select
            value={teamId ?? ''}
            onChange={(e) => chooseTeam(e.target.value)}
            className="rounded-lg border-0 bg-white py-1.5 pl-3 pr-8 text-sm text-slate-900 ring-1 ring-slate-300"
          >
            <option value="">All teams</option>
            {sortedTeams.map((t) => (
              <option key={t.team_id} value={t.team_id}>
                {t.team_name}
              </option>
            ))}
          </select>
        </label>
        {/* one row that scrolls sideways on phones */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Kind of change">
          {CHANGE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={type === f.id}
              onClick={() => setType(f.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ring-1 transition-colors ${
                type === f.id
                  ? 'bg-slate-900 text-white ring-slate-900'
                  : 'bg-white text-slate-600 ring-slate-300 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="text-red-600">Failed to load this week&rsquo;s changes: {error.message}</p>
      ) : isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <ChangeCardSkeleton key={i} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-sm text-slate-500 ring-1 ring-slate-200">
          {events.length === 0
            ? 'No changes in the last week. The feed fills up again once games are being played.'
            : 'No changes of this kind for this team in the last week.'}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((e) => (
            <ChangeCard key={e.event_id} event={e} />
          ))}
        </div>
      )}
    </>
  )
}
