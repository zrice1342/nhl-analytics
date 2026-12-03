import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerGame } from '../api/types'
import Card from './Card'

const WINDOW = 5

function rollingXgfPct(games: PlayerGame[]) {
  // games without NHL shift data have null on-ice values: roll over the rest
  const tracked = games.flatMap((g) =>
    g.xgf_5v5 === null || g.xga_5v5 === null
      ? []
      : [{ date: g.game_date, xgf: g.xgf_5v5, xga: g.xga_5v5 }],
  )
  return tracked.slice(WINDOW - 1).map((g, i) => {
    const recent = tracked.slice(i, i + WINDOW)
    const xgf = recent.reduce((sum, r) => sum + r.xgf, 0)
    const xga = recent.reduce((sum, r) => sum + r.xga, 0)
    return { date: g.date, xgfPct: xgf + xga === 0 ? null : (xgf / (xgf + xga)) * 100 }
  })
}
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function PlayerXgfChart({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, { game_type: gameType }, signal),
  })
  if (!games) return null
  const data = rollingXgfPct(games)

  return (
    <Card
      title="5v5 xGF% trend"
      subtitle={`Rolling ${WINDOW}-game share of expected goals while on the ice; 50% is even`}
    >
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">Not enough games with shift data for a {WINDOW}-game window.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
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
              domain={[20, 80]}
              ticks={[20, 35, 50, 65, 80]}
              unit="%"
              width={44}
              tick={{ fontSize: 12, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
            />
            <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="4 4" />
            <Tooltip
              cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
              contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
              formatter={(value) => [`${Number(value).toFixed(1)}%`, 'xGF%']}
              labelFormatter={(date) => `${WINDOW} games ending ${date}`}
            />
            <Line
              type="linear"
              dataKey="xgfPct"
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
