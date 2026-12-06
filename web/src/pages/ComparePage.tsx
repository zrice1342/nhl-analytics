import { useQueries } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { getJson } from '../api/client'
import type { PercentileStat, Percentiles, Player } from '../api/types'
import ScopeControls from '../components/ScopeControls'
import PlayerSearch from '../components/PlayerSearch'
import Tooltip from '../components/Tooltip'
import Headshot from '../components/Headshot'
import PageHero from '../components/PageHero'
import TeamLogo from '../components/TeamLogo'
import { teamColors } from '../teams'
import { seasonLabel } from '../seasons'
import { useScope, useScopeSearch } from '../hooks/useScope'
import { percentilesQuery } from '../hooks/usePercentiles'
import { PERCENTILE_STATS, percentileColor } from '../percentileStats'

// more than this and the columns get too narrow to read on a laptop
const MAX_PLAYERS = 5

/**
 * Player ids from the URL: ?p=8478402,8477934 (in the order they were added). The old
 * two-slot links (?a=..&b=..) still work.
 */
function parseIds(params: URLSearchParams): number[] {
  const raw = params.get('p')?.split(',') ?? [params.get('a'), params.get('b')]
  const ids = raw.map(Number).filter((n) => Number.isInteger(n) && n > 0)
  return [...new Set(ids)].slice(0, MAX_PLAYERS)
}

function Cell({ stat, best }: { stat: PercentileStat | undefined; best: boolean }) {
  if (!stat || stat.percentile === null) return <div className="text-right text-sm text-slate-400">–</div>
  const info = PERCENTILE_STATS[stat.stat]
  const rank = Math.round(stat.percentile * 100)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_1.75rem] items-center gap-2 text-sm">
      <div className="h-2.5 rounded-full bg-slate-100">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(rank, 2)}%`, backgroundColor: percentileColor(stat.percentile) }}
        />
      </div>
      <span className="text-right text-xs tabular-nums text-slate-500">{stat.value === null ? '–' : info.format(stat.value)}</span>
      <span className={`text-right tabular-nums ${best ? 'font-bold text-slate-900' : 'text-slate-600'}`}>{rank}</span>
    </div>
  )
}

function Header({ player, percentiles, onRemove }: { player?: Player; percentiles?: Percentiles; onRemove: () => void }) {
  const search = useScopeSearch()
  return (
    <div className="flex items-start justify-between gap-2">
      {player && (
        <Headshot
          url={player.headshot_url}
          name={player.full_name}
          color={teamColors(player.current_team_abbrev).color}
          className="h-12 w-12"
        />
      )}
      <div className="min-w-0 flex-1">
        {player ? (
          <Link
            to={{ pathname: `/players/${player.player_id}`, search }}
            className="block truncate font-semibold text-slate-900 hover:text-sky-700 hover:underline"
          >
            {player.full_name}
          </Link>
        ) : (
          <span className="text-sm text-slate-400">Loading…</span>
        )}
        {player && (
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <TeamLogo abbrev={player.current_team_abbrev} className="h-4 w-4" />
            {player.current_team_abbrev} · {player.position}
            {percentiles && ` · vs ${percentiles.group_size} ${percentiles.group}`}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${player?.full_name ?? 'player'}`}
        className="shrink-0 text-lg leading-none text-slate-400 hover:text-slate-700"
      >
        ×
      </button>
    </div>
  )
}

export default function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { scope } = useScope()
  const ids = parseIds(searchParams)

  const setIds = (next: number[]) =>
    setSearchParams(
      (params) => {
        params.delete('a')
        params.delete('b')
        if (next.length === 0) params.delete('p')
        else params.set('p', next.join(','))
        return params
      },
      { replace: true },
    )

  const players = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['player', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getJson<Player>(`/players/${id}`, {}, signal),
    })),
  })
  const percentiles = useQueries({ queries: ids.map((id) => percentilesQuery(id, scope)) })

  // every stat any player has, in the API's order (skaters and goalies differ)
  const statOrder = percentiles
    .flatMap((q) => q.data?.stats ?? [])
    .map((s) => s.stat)
    .filter((s, i, all) => all.indexOf(s) === i && PERCENTILE_STATS[s])
  const groups = [...new Set(statOrder.map((s) => PERCENTILE_STATS[s].group))]
  const find = (i: number, stat: string) => percentiles[i].data?.stats.find((s) => s.stat === stat)
  /** the highest percentile in a row, so the leader stands out (only with 2+ to compare) */
  const bestOf = (stat: string) => {
    const ranks = ids.map((_, i) => find(i, stat)?.percentile ?? null).filter((p): p is number => p !== null)
    return ranks.length > 1 ? Math.max(...ranks) : null
  }

  const canAdd = ids.length < MAX_PLAYERS
  // stat names + one column per player; 5 players fit a laptop screen, phones scroll sideways
  const columns = Math.max(ids.length, 1)
  const gridTemplate = `minmax(6.5rem, 10rem) repeat(${columns}, minmax(10rem, 1fr))`

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow={`${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`}
        title="Compare"
        subtitle="Percentile ranks within each player’s position group: 100 = best; the top rank in each row is bold."
      >
        {/* the picker sits in the banner, in a panel the size of the other pages' cards;
            one row at every width, so the banner never grows on a phone (mb-1 matches
            the card row's phone padding) */}
        <div className="mb-1 flex h-[5.75rem] items-center gap-4 rounded-xl lg:mb-0 bg-white/[0.06] px-4 ring-1 ring-white/10">
          {canAdd ? (
            <div className="min-w-0 flex-1 text-slate-900 sm:max-w-80">
              <PlayerSearch
                placeholder={ids.length === 0 ? 'Pick a player…' : 'Add a player…'}
                onSelect={(p) => setIds([...ids, p.player_id])}
              />
            </div>
          ) : (
            <span className="min-w-0 flex-1 text-sm text-slate-300 sm:flex-none">Remove a player (×) to add another.</span>
          )}
          <span className="shrink-0 whitespace-nowrap text-sm text-slate-300">
            <span className="font-display text-2xl font-bold text-white">{ids.length}</span>
            <span className="sm:hidden">/{MAX_PLAYERS}</span>
            <span className="hidden sm:inline"> of {MAX_PLAYERS} players</span>
          </span>
        </div>
      </PageHero>

      <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        {/* season controls in the toolbar, like the other listing pages */}
        <div className="border-b border-slate-200 p-4">
          <ScopeControls />
        </div>
        {/* wide comparisons scroll sideways; the stat names stay put */}
        <div className="overflow-x-auto p-5">
          <div className="grid gap-x-5 gap-y-2" style={{ gridTemplateColumns: gridTemplate }}>
            <div className="sticky left-0 z-10 bg-white" />
            {ids.map((id, i) => (
              <Header
                key={id}
                player={players[i].data}
                percentiles={percentiles[i].data}
                onRemove={() => setIds(ids.filter((x) => x !== id))}
              />
            ))}

            {groups.map((group) => (
              <div key={group} className="contents">
                <h3 className="sticky left-0 z-10 col-span-1 bg-white pt-4 text-xs font-medium uppercase tracking-wide text-slate-500">
                  {group}
                </h3>
                <div style={{ gridColumn: `span ${columns}` }} />
                {statOrder
                  .filter((s) => PERCENTILE_STATS[s].group === group)
                  .map((s) => {
                    const best = bestOf(s)
                    return (
                      <div key={s} className="contents">
                        <span className="sticky left-0 z-10 bg-white pr-2 text-sm text-slate-600">
                          <Tooltip text={PERCENTILE_STATS[s].description}>{PERCENTILE_STATS[s].label}</Tooltip>
                        </span>
                        {ids.map((id, i) => {
                          const stat = find(i, s)
                          return <Cell key={id} stat={stat} best={best !== null && stat?.percentile === best} />
                        })}
                      </div>
                    )
                  })}
              </div>
            ))}
          </div>
          {ids.length < 2 && (
            <p className="mt-6 text-sm text-slate-500">
              {ids.length === 0 ? 'Pick players to compare.' : 'Add another player to compare.'}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
