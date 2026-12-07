import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getJson } from '../api/client'
import type { GoalieSeason } from '../api/types'
import { scopeParams, useScope, useScopeSearch } from '../hooks/useScope'
import { defaultGoalieMinGp } from '../seasons'
import { extremes, niceAxis } from '../chartAxis'
import Card from './Card'
import ScatterLabels from './ScatterLabels'

interface Point {
  player_id: number
  name: string
  label: string
  teams: string
  x: number
  y: number
}

const axisTick = { fontSize: 12, fill: '#64748b' }

/**
 * How hard each goalie's shots were (xGA/60) against how well he did with them (GSAx/60).
 * Separates "good" from "sheltered by his defence".
 */
export default function GoalieWorkloadChart() {
  const { scope, seasons } = useScope()
  const search = useScopeSearch()
  const navigate = useNavigate()
  // same queryKey as the goalie leaderboard: one shared request
  const { data } = useQuery({
    queryKey: ['leaderboard', 'goalies', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<GoalieSeason[]>('/leaderboards/goalies', scopeParams(scope), signal),
    placeholderData: keepPreviousData,
  })
  if (!data) return null

  const minGp = defaultGoalieMinGp(seasons, scope)
  const points: Point[] = data
    .filter((g) => g.gp >= minGp && g.xga_per60 !== null && g.gsax_per60 !== null)
    .map((g) => ({
      player_id: g.player_id,
      name: g.player_name,
      // "C. Hellebuyck" -> "Hellebuyck": short labels collide less
      label: g.player_name.replace(/^[A-Z]\.\s*/, ''),
      teams: g.teams,
      x: g.xga_per60!,
      y: g.gsax_per60!,
    }))
  if (points.length === 0) return null

  const avgX = points.reduce((a, p) => a + p.x, 0) / points.length
  const xAxis = niceAxis(Math.min(...points.map((p) => p.x)) - 0.05, Math.max(...points.map((p) => p.x)) + 0.05)
  const yAxis = niceAxis(Math.min(...points.map((p) => p.y), 0) - 0.05, Math.max(...points.map((p) => p.y), 0) + 0.05)
  const always = extremes(points, (p) => p.player_id, (p) => p.x, (p) => p.y)

  return (
    <Card
      title="Workload vs results"
      subtitle={`Goalies with ${minGp}+ games. Right = harder shots faced; up = saved more than expected. Click a goalie.`}
    >
      <ResponsiveContainer width="100%" height={420}>
        <ScatterChart margin={{ top: 16, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="#e2e8f0" />
          <XAxis
            type="number"
            dataKey="x"
            domain={xAxis.domain}
            ticks={xAxis.ticks}
            tickFormatter={xAxis.format}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: '#cbd5e1' }}
            label={{ value: 'Shot difficulty faced (xGA/60) →', position: 'insideBottom', offset: -4, fontSize: 12, fill: '#64748b' }}
            height={40}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={yAxis.domain}
            ticks={yAxis.ticks}
            tickFormatter={yAxis.format}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={56}
            label={{ value: 'GSAx per 60 ↑', angle: -90, position: 'insideLeft', offset: 12, fontSize: 12, fill: '#64748b', style: { textAnchor: 'middle' } }}
          />
          <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'As expected', position: 'insideBottomRight', fontSize: 11, fill: '#64748b' }} />
          <ReferenceLine x={avgX} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'League avg', position: 'insideTopLeft', fontSize: 11, fill: '#64748b' }} />
          <Tooltip
            cursor={false}
            content={({ payload }) => {
              const p = payload?.[0]?.payload as Point | undefined
              if (!p) return null
              return (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
                  <div className="font-semibold text-slate-900">
                    {p.name} <span className="font-normal text-slate-400">{p.teams}</span>
                  </div>
                  <div className="tabular-nums text-slate-600">
                    xGA/60 {p.x.toFixed(2)} · GSAx/60 {p.y > 0 ? '+' : ''}
                    {p.y.toFixed(2)}
                  </div>
                </div>
              )
            }}
          />
          <Scatter
            data={points}
            fill="#2370cd"
            stroke="#ffffff"
            strokeWidth={2}
            cursor="pointer"
            isAnimationActive={false}
            onClick={(p) => {
              const g = p as unknown as Point
              navigate({ pathname: `/players/${g.player_id}`, search })
            }}
          >
          </Scatter>
          <ScatterLabels
            points={points.map((p) => ({ key: p.player_id, x: p.x, y: p.y, label: p.label, priority: always.has(p.player_id) }))}
            corners={{
              topRight: 'Hard shots, saved more',
              topLeft: 'Easy shots, saved more',
              bottomRight: 'Hard shots, allowed more',
              bottomLeft: 'Easy shots, allowed more',
            }}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </Card>
  )
}
