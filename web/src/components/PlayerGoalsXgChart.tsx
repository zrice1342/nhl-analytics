import { useQuery } from '@tanstack/react-query'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getJson } from '../api/client'
import type { PlayerGame, Scope } from '../api/types'
import { scopeParams } from '../hooks/useScope'
import Card from './Card'

/** running totals of goals and ixG, game by game */
function cumulative(games: PlayerGame[]) {
  const out: { date: string; goals: number; ixg: number }[] = []
  for (const g of games) {
    const prev = out.at(-1) ?? { goals: 0, ixg: 0 }
    out.push({ date: g.game_date, goals: prev.goals + g.goals, ixg: prev.ixg + g.ixg })
  }
  return out
}

/**
 * Season-to-date goals against expected goals. Both lines count goals, so they share one
 * axis. When goals climb away from ixG during a hot streak, he's finishing above his
 * chances; when both climb together, the streak came from getting more good chances.
 */
export default function PlayerGoalsXgChart({ playerId, scope }: { playerId: number; scope: Scope }) {
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, scopeParams(scope), signal),
  })
  if (!games || games.length === 0) return null

  const data = cumulative(games)

  return (
    <Card
      title="Goals vs expected goals"
      subtitle="Season to date. Goals pulling above ixG means he's finishing better than his chances; both rising together means he's getting more good chances."
    >
      <ResponsiveContainer width="100%" height={260}>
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
            allowDecimals={false}
            width={36}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
            contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
            formatter={(value, name) => [name === 'Goals' ? value : Number(value).toFixed(1), name]}
            labelFormatter={(date) => `Through ${date}`}
          />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
          <Line
            name="Goals"
            type="stepAfter"
            dataKey="goals"
            stroke="#2370cd"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {/* dashed + gray: expected is the baseline, so identity isn't colour alone */}
          <Line
            name="Expected (ixG)"
            type="linear"
            dataKey="ixg"
            stroke="#64748b"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </Card>
  )
}
