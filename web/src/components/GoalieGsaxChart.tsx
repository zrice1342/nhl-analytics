import { BETTER, WORSE } from '../colors'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getJson } from '../api/client'
import type { GoalieGame, Scope } from '../api/types'
import { shortDate } from '../changes'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import TooltipText from './Tooltip'
import { scopeParams } from '../hooks/useScope'

/** running GSAx total through the season: streaks show as slopes, slumps as dips */
export default function GoalieGsaxChart({ playerId, scope }: { playerId: number; scope: Scope }) {
  // same queryKey as the goalie game log: one shared request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'goalie-games', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<GoalieGame[]>(`/players/${playerId}/goalie-games`, scopeParams(scope), signal),
  })
  if (!games || games.length < 2) return null

  const data = games.reduce<{ date: string; opp: string; game: number; total: number }[]>(
    (acc, g) => [...acc, { date: g.game_date, opp: g.opponent_abbrev, game: g.gsax, total: (acc.at(-1)?.total ?? 0) + g.gsax }],
    [],
  )
  const max = Math.max(...data.map((d) => Math.abs(d.total)), 1)
  const bound = Math.ceil(max / 5) * 5

  return (
    <Card
      title={<TooltipText text={GLOSSARY.gsax}>Goals saved above expected, game by game</TooltipText>}
      subtitle="Running total through the season. Rising = stopping more than an average goalie would; falling = fewer."
    >
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            {/* blue above zero, red below: the split sits where 0 falls on the y-axis */}
            <linearGradient id="gsax-split" x1="0" y1="0" x2="0" y2="1">
              <stop offset="50%" stopColor={BETTER} stopOpacity={0.25} />
              <stop offset="50%" stopColor={WORSE} stopOpacity={0.25} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} minTickGap={40} />
          <YAxis
            domain={[-bound, bound]}
            width={40}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine y={0} stroke="#94a3b8" />
          <Tooltip
            cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
            contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
            labelFormatter={(date, payload) => {
              const opp = payload?.[0]?.payload?.opp
              return opp ? `${shortDate(String(date))} vs ${opp}` : shortDate(String(date))
            }}
            formatter={(value, _name, item) => {
              const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`
              return [`${fmt(Number(value))} (this game ${fmt(item.payload.game)})`, 'Season GSAx']
            }}
          />
          <Area
            type="linear"
            dataKey="total"
            stroke="#2370cd"
            strokeWidth={2}
            fill="url(#gsax-split)"
            dot={false}
            activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </Card>
  )
}
