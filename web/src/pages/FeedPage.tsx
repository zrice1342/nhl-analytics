import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { feedQuery, teamLeaderboardQuery } from '../api/queries'
import type { ChangeEvent } from '../api/types'
import { rowValues, stripScale, topPct } from '../changeRows'
import { bigFigures, changeTag, shortDate } from '../changes'
import { BETTER, WORSE } from '../colors'
import { ChangeStrip, LineCard, StreakRow, TeamMark } from '../components/ChangeStrip'
import PageHero from '../components/PageHero'
import { useSeasons, seasonLabel } from '../seasons'

const TEAM_KEY = 'feed.team'
// rows shown per strip before "Show all"
const FIRST = 6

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
 * The home page: what changed around the league this week, by kind of change. Each row
 * compares a player's (or team's) last 10 games with the games before, on one axis per
 * metric: the hollow dot is before, the solid dot now.
 */
export default function FeedPage() {
  const [searchParams] = useSearchParams()
  // the skater leaderboard used to live here: keep old ?tab= links working
  if (searchParams.has('tab')) return <Navigate to={{ pathname: '/skaters', search: `?${searchParams}` }} replace />
  return <Feed />
}

const isMetric = (metric: string) => (e: ChangeEvent) => e.metric === metric

function Feed() {
  const season = useSeasons()[0].season
  const [teamId, setTeamId] = useState<number | null>(loadTeam)
  const [showEnded, setShowEnded] = useState(false)
  const { data: events, error, isPending } = useQuery(feedQuery(season))
  const { data: teams } = useQuery(teamLeaderboardQuery({ season, gameType: 2 }))

  const all = events ?? []
  const shown = all.filter((e) => (teamId === null || e.team_id === teamId) && (showEnded || e.state !== 'ended'))
  const ended = all.filter((e) => (teamId === null || e.team_id === teamId) && e.state === 'ended').length
  const sortedTeams = [...(teams ?? [])].sort((a, b) => a.team_name.localeCompare(b.team_name))
  const of = (type: ChangeEvent['change_type']) => shown.filter((e) => e.change_type === type)

  function chooseTeam(value: string) {
    const id = value === '' ? null : Number(value)
    setTeamId(id)
    saveTeam(id)
  }

  // the week the feed covers: the 7 days up to the newest change
  const newest = all.reduce((m, e) => (e.first_seen > m ? e.first_seen : m), '')
  const weekStart = newest ? new Date(new Date(`${newest}T12:00:00`).getTime() - 6 * 864e5).toISOString().slice(0, 10) : ''
  // the lead stories: the three biggest changes with a number to show (the feed is best first)
  const leads = shown.filter((e) => bigFigures(e) !== null && e.change_type !== 'absence').slice(0, 3)

  const role = of('role')
  const play = of('play')
  const finishing = of('finishing')
  const goalie = of('goalie')

  return (
    <>
      <PageHero
        eyebrow={newest ? `${shortDate(weekStart)} – ${shortDate(newest)} · ${seasonLabel(season)}` : seasonLabel(season)}
        title="This Week"
        subtitle={
          <>
            Who&rsquo;s playing more, who&rsquo;s on a new line, who&rsquo;s hot and who&rsquo;s cold. Every line below
            compares a player&rsquo;s last 10 games with the games before.
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <select
              aria-label="Team"
              value={teamId ?? ''}
              onChange={(e) => chooseTeam(e.target.value)}
              className="rounded-md border border-white/15 bg-white/5 py-1.5 pl-3 pr-8 text-slate-100 [&>option]:text-slate-900"
            >
              <option value="">All teams</option>
              {sortedTeams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  {t.team_name}
                </option>
              ))}
            </select>
            <Link to="/skaters" className="border-b border-dotted border-white/30 text-slate-300 hover:text-white">
              Season leaders →
            </Link>
          </div>
        }
      >
        {leads.length > 0 && (
          <div className="mt-2 grid border-t border-white/10 md:grid-cols-3">
            {leads.map((e, i) => (
              <Lead key={e.event_id} e={e} first={i === 0} />
            ))}
          </div>
        )}
      </PageHero>

      {error ? (
        <p className="text-red-600">Failed to load this week&rsquo;s changes: {error.message}</p>
      ) : isPending ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-sm text-slate-500 ring-1 ring-slate-200">
          {all.length === 0
            ? 'No changes in the last week. The feed fills up again once games are being played.'
            : 'No changes for this team in the last week.'}
        </p>
      ) : (
        <div className="space-y-11">
          {role.length > 0 && (
            <Section id="ice" title="Ice time" dek="Ice time a game at 5v5, last 10 games vs before. Hollow dot is before, solid dot is now.">
              <Strip events={role.filter(isMetric('toi5'))} metric="toi5" />
              <Strip events={role.filter(isMetric('pp_share'))} metric="pp_share" title="Power-play share" />
            </Section>
          )}

          {of('lines').length > 0 && (
            <Section id="lines" title="New lines" dek="Most-used forward line over the last 5 games, by shared 5v5 time.">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {of('lines').map((e) => (
                  <LineCard key={e.event_id} e={e} />
                ))}
              </div>
            </Section>
          )}

          {play.length > 0 && (
            <Section
              id="play"
              title="5v5 play"
              dek="Blue is better, red is worse. Only swings rarer than 95% of 10-game stretches for similar players."
            >
              <Strip events={play.filter(isMetric('xgf_pct'))} metric="xgf_pct" title="Share of 5v5 chances (xGF%)" />
              <Strip events={play.filter(isMetric('xgf60'))} metric="xgf60" title="Chances created per 60 (xGF/60)" />
              <Strip events={play.filter(isMetric('xga60'))} metric="xga60" title="Chances allowed per 60 (xGA/60, lower is better)" />
            </Section>
          )}

          {finishing.length > 0 && (
            <Section
              id="finishing"
              title="Finishing"
              dek="Goals vs expected goals over the last 10. Hollow dot is expected, solid dot is actual. Hot and cold finishing rarely lasts."
            >
              <div className="grid gap-7 lg:grid-cols-2">
                <Strip events={finishing.filter((e) => e.direction === 'hot')} metric="finishing" title="Running hot" narrow />
                <Strip events={finishing.filter((e) => e.direction === 'cold')} metric="finishing" title="Running cold" narrow />
              </div>
            </Section>
          )}

          {(of('streak').length > 0 || goalie.length > 0) && (
            <div className="grid gap-11 lg:grid-cols-2 lg:gap-7">
              {of('streak').length > 0 && (
                <Section id="streaks" title="Streaks" dek="Active point streaks of 7+ games.">
                  <div className="rounded-xl bg-white ring-1 ring-slate-200">
                    {of('streak').map((e) => (
                      <StreakRow key={e.event_id} e={e} />
                    ))}
                  </div>
                </Section>
              )}
              {goalie.length > 0 && (
                <Section id="goalies" title="Goalies" dek="Team goals saved above expected, and who's starting, last 10 games.">
                  <Strip events={goalie.filter(isMetric('gsax10'))} metric="gsax10" narrow />
                  <Strip events={goalie.filter(isMetric('starter_share'))} metric="starter_share" title="Starts" narrow />
                </Section>
              )}
            </div>
          )}

          {of('absence').length > 0 && (
            <Section id="out" title="Out of the lineup">
              <p className="ml-[22px] text-sm leading-loose text-slate-500">
                {of('absence').map((e, i) => (
                  <span key={e.event_id}>
                    {i > 0 && <span aria-hidden> · </span>}
                    <Link to={`/events/${e.event_id}`} className="font-semibold text-slate-900 hover:underline">
                      {e.entity_name}
                    </Link>{' '}
                    {Math.round(e.after ?? 0)}
                  </span>
                ))}{' '}
                <span className="text-slate-400">games missed in a row</span>
              </p>
            </Section>
          )}
        </div>
      )}

      <p className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-400">
        Each comparison uses the last 10 games against the games before them this season. &ldquo;Top 3%&rdquo; means the
        swing is rarer than 97% of 10-game stretches for similar players since 2024&ndash;25. Ice-time changes of 2:00 or
        more are always listed.
        <label className="ml-3 inline-flex items-center gap-1.5 text-slate-500">
          <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} />
          Show changes that have ended{ended > 0 && ` (${ended})`}
        </label>
      </p>
    </>
  )
}

function Section({ id, title, dek, children }: { id: string; title: string; dek?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4">
      <div className="mb-1 flex items-center gap-3">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#d1343a] shadow-[0_0_0_3px_rgba(209,52,58,0.15)]" aria-hidden />
        <h2 className="font-display text-[26px] font-bold uppercase leading-none tracking-wide">{title}</h2>
        <span className="h-0.5 flex-1 bg-[#2b5ea7] opacity-20" aria-hidden />
      </div>
      {dek && <p className="mb-3.5 ml-[22px] mt-1.5 text-sm text-slate-500">{dek}</p>}
      <div className="space-y-4">{children}</div>
    </section>
  )
}

/** one metric's rows on a shared axis; the first few, then "Show all" */
function Strip({ events, metric, title, narrow = false }: { events: ChangeEvent[]; metric: string; title?: string; narrow?: boolean }) {
  const [all, setAll] = useState(false)
  if (events.length === 0) return null
  const visible = all ? events : events.slice(0, FIRST)
  return (
    <div>
      {title && <h3 className="mb-1.5 mt-1 font-display text-xs font-semibold uppercase tracking-widest text-slate-500">{title}</h3>}
      {/* one axis for every row, fitted to all of them so it doesn't jump on "Show all" */}
      <ChangeStrip events={visible} scale={stripScale(metric, events)} narrow={narrow} />
      {events.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 text-sm text-slate-500 hover:text-slate-900">
          {all ? 'Show fewer' : `Show all ${events.length} →`}
        </button>
      )}
    </div>
  )
}

/** a lead story on the navy hero: the tag, who, before -> now, the sentence */
function Lead({ e, first }: { e: ChangeEvent; first: boolean }) {
  const figures = bigFigures(e)
  const r = rowValues(e)
  const top = topPct(e)
  // the better/worse pair lightened to read on navy; ice time stays white
  const onNavy = r.color === BETTER ? '#93c5fd' : r.color === WORSE ? '#fca5a5' : undefined
  return (
    <Link
      to={`/events/${e.event_id}`}
      className={`group block py-5 md:py-6 ${first ? 'md:pr-6' : 'border-t border-white/10 md:border-l md:border-t-0 md:px-6'}`}
    >
      <div className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-sky-300">{changeTag(e).label}</div>
      <h3 className="mt-2 font-display text-3xl font-bold uppercase leading-none tracking-wide group-hover:underline">
        {e.entity_type === 'team' ? `${e.team_abbrev} team` : e.entity_name}
      </h3>
      <div className="mt-1 text-xs text-slate-400">
        <TeamMark abbrev={e.team_abbrev} className="text-slate-400" />
      </div>
      {figures && (
        <div className="mt-3.5 flex flex-wrap items-baseline gap-2.5">
          {figures.before !== undefined && (
            <>
              <span className="font-display text-[22px] font-semibold text-slate-400">{figures.before}</span>
              <span className="text-slate-500" aria-label="to">
                →
              </span>
            </>
          )}
          <span className="font-display text-[44px] font-bold leading-none" style={onNavy ? { color: onNavy } : undefined}>
            {figures.after}
          </span>
          <span className="text-xs text-slate-400">{figures.unit}</span>
        </div>
      )}
      <p className="mt-3 text-sm text-slate-300">{e.card_text}</p>
      <div className="mt-2.5 text-xs text-slate-400">
        {shortDate(e.first_seen)}
        {top !== null && ` · Top ${top}%`}
      </div>
    </Link>
  )
}
