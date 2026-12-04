import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { getJson } from '../api/client'
import type { Percentiles, PercentileStat, Player } from '../api/types'
import GameTypeToggle from '../components/GameTypeToggle'
import PlayerSearch from '../components/PlayerSearch'
import Tooltip from '../components/Tooltip'
import { SEASON_LABEL } from '../format'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'
import { usePercentiles } from '../hooks/usePercentiles'
import { PERCENTILE_STATS, percentileColor } from '../percentileStats'

type Slot = 'a' | 'b'

function usePlayer(id: number | null) {
  return useQuery({
    queryKey: ['player', id],
    queryFn: ({ signal }) => getJson<Player>(`/players/${id}`, {}, signal),
    enabled: id !== null,
  })
}

function Cell({ stat }: { stat: PercentileStat | undefined }) {
  if (!stat || stat.percentile === null) return <div className="text-right text-sm text-slate-400">–</div>
  const info = PERCENTILE_STATS[stat.stat]
  const rank = Math.round(stat.percentile * 100)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_2rem] items-center gap-2 text-sm">
      <div className="h-2.5 rounded-full bg-slate-100">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(rank, 2)}%`, backgroundColor: percentileColor(stat.percentile) }}
        />
      </div>
      <span className="text-right text-xs tabular-nums text-slate-500">{stat.value === null ? '–' : info.format(stat.value)}</span>
      <span className="text-right font-semibold tabular-nums text-slate-900">{rank}</span>
    </div>
  )
}

function Header({ player, percentiles, onClear }: { player?: Player; percentiles?: Percentiles; onClear: () => void }) {
  const [gameType] = useGameType()
  if (!player) return null
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <Link
          to={{ pathname: `/players/${player.player_id}`, search: gameTypeSearch(gameType) }}
          className="text-lg font-semibold text-slate-900 hover:text-sky-700 hover:underline"
        >
          {player.full_name}
        </Link>
        <div className="text-xs text-slate-500">
          {player.current_team_abbrev} · {player.position}
          {percentiles && ` · vs ${percentiles.group_size} ${percentiles.group}`}
        </div>
      </div>
      <button type="button" onClick={onClear} className="text-xs text-slate-400 hover:text-slate-700">
        change
      </button>
    </div>
  )
}

export default function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [gameType, setGameType] = useGameType()
  const idOf = (slot: Slot) => {
    const n = Number(searchParams.get(slot))
    return Number.isInteger(n) && n > 0 ? n : null
  }
  const ids = { a: idOf('a'), b: idOf('b') }

  const setSlot = (slot: Slot, id: number | null) =>
    setSearchParams(
      (params) => {
        if (id === null) params.delete(slot)
        else params.set(slot, String(id))
        return params
      },
      { replace: true },
    )

  const players = { a: usePlayer(ids.a), b: usePlayer(ids.b) }
  const pa = usePercentiles(ids.a ?? 0, gameType, ids.a !== null)
  const pb = usePercentiles(ids.b ?? 0, gameType, ids.b !== null)
  const percentiles = { a: ids.a ? pa.data : undefined, b: ids.b ? pb.data : undefined }

  // every stat either player has, in the API's order (skaters and goalies differ)
  const statOrder = [...(percentiles.a?.stats ?? []), ...(percentiles.b?.stats ?? [])]
    .map((s) => s.stat)
    .filter((s, i, all) => all.indexOf(s) === i && PERCENTILE_STATS[s])
  const find = (slot: Slot, stat: string) => percentiles[slot]?.stats.find((s) => s.stat === stat)
  const groups = [...new Set(statOrder.map((s) => PERCENTILE_STATS[s].group))]

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Compare players {SEASON_LABEL}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Percentile ranks: each player against his own position group. 100 = best.
          </p>
        </div>
        <GameTypeToggle value={gameType} onChange={setGameType} />
      </header>

      <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="grid gap-6 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="hidden md:block" />
          {(['a', 'b'] as const).map((slot) => (
            <div key={slot}>
              {ids[slot] === null ? (
                <PlayerSearch
                  placeholder={slot === 'a' ? 'First player…' : 'Second player…'}
                  onSelect={(p) => setSlot(slot, p.player_id)}
                />
              ) : (
                <Header player={players[slot].data} percentiles={percentiles[slot]} onClear={() => setSlot(slot, null)} />
              )}
            </div>
          ))}
        </div>

        {statOrder.length > 0 && (
          <div className="mt-6 space-y-5">
            {groups.map((group) => (
              <div key={group}>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{group}</h3>
                <ul className="space-y-2">
                  {statOrder
                    .filter((s) => PERCENTILE_STATS[s].group === group)
                    .map((s) => (
                      <li key={s} className="grid items-center gap-x-6 gap-y-1 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)]">
                        <span className="text-sm text-slate-600">
                          <Tooltip text={PERCENTILE_STATS[s].description}>{PERCENTILE_STATS[s].label}</Tooltip>
                        </span>
                        <Cell stat={find('a', s)} />
                        <Cell stat={find('b', s)} />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {statOrder.length === 0 && (
          <p className="mt-6 text-sm text-slate-500">Pick two players to compare.</p>
        )}
      </section>
    </div>
  )
}
