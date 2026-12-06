import { useQuery } from '@tanstack/react-query'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getJson } from '../api/client'
import type { PlayerGame, Scope } from '../api/types'
import { scopeParams } from '../hooks/useScope'
import Card from './Card'

// one sky hue, light -> dark with points; 0 is a quiet gray so streaks read as blocks of colour
const CELL: { min: number; label: string; className: string }[] = [
  { min: 3, label: '3+', className: 'bg-sky-800' },
  { min: 2, label: '2', className: 'bg-sky-600' },
  { min: 1, label: '1', className: 'bg-sky-300' },
  { min: 0, label: '0', className: 'bg-slate-200' },
]
const cellFor = (points: number) => CELL.find((c) => points >= c.min)!

/** rolling points per game over the last `window` games */
function rollingPointsPerGame(games: PlayerGame[], window: number) {
  return games.slice(window - 1).map((g, i) => {
    const recent = games.slice(i, i + window)
    return { date: g.game_date, ppg: recent.reduce((sum, r) => sum + r.points, 0) / window }
  })
}

/** Game-by-game points (streaks show up as runs of colour) and a rolling points-per-game line. */
export default function PlayerScoringTrend({ playerId, scope }: { playerId: number; scope: Scope }) {
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, scopeParams(scope), signal),
  })
  if (!games || games.length === 0) return null

  const window = scope.gameType === 3 ? 4 : 10
  const seasonPpg = games.reduce((sum, g) => sum + g.points, 0) / games.length
  const data = rollingPointsPerGame(games, window)
  // round ticks: every 0.5 up to the next half-point above the peak (every 1 past 3)
  const top = Math.max(1, Math.ceil(Math.max(seasonPpg, ...data.map((d) => d.ppg)) * 2) / 2)
  const step = top > 3 ? 1 : 0.5
  const ticks = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step)

  return (
    <Card title="Scoring streaks" subtitle="Each square is a game, shaded by points. Runs of colour are point streaks; gray runs are droughts.">
      <div className="flex flex-wrap gap-0.5" role="img" aria-label={`Points in each of ${games.length} games`}>
        {games.map((g) => (
          <span
            key={g.game_id}
            title={`${g.game_date} ${g.is_home ? 'vs' : '@'} ${g.opponent_abbrev}: ${g.goals} G, ${g.assists} A`}
            className={`h-3.5 w-3.5 rounded-[3px] ${cellFor(g.points).className}`}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
        Points
        {[...CELL].reverse().map((c) => (
          <span key={c.label} className="flex items-center gap-1">
            <span className={`inline-block h-2.5 w-2.5 rounded-[2px] ${c.className}`} />
            {c.label}
          </span>
        ))}
      </div>

      <h3 className="mb-1 mt-5 text-xs font-medium uppercase tracking-wide text-slate-500">
        Points per game, rolling {window} games
      </h3>
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">Not enough games for a {window}-game window.</p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12, fill: '#64748b' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              minTickGap={40}
            />
            <YAxis
              domain={[0, ticks.at(-1)!]}
              ticks={ticks}
              width={36}
              tick={{ fontSize: 12, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
            />
            <ReferenceLine
              y={seasonPpg}
              stroke="#94a3b8"
              strokeDasharray="4 4"
              label={{ value: `season ${seasonPpg.toFixed(2)}`, position: 'insideTopLeft', fontSize: 11, fill: '#64748b' }}
            />
            <Tooltip
              cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
              contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
              formatter={(value) => [Number(value).toFixed(2), 'Points / game']}
              labelFormatter={(date) => `${window} games ending ${date}`}
            />
            <Line
              type="linear"
              dataKey="ppg"
              stroke="#2370cd"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </Card>
  )
}
