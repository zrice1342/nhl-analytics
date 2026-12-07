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
import type { TeamSeason } from '../api/types'
import { scopeParams, useScope, useScopeSearch } from '../hooks/useScope'
import { extremes, niceAxis } from '../chartAxis'
import Card from './Card'
import ScatterLabels from './ScatterLabels'

interface Point {
  team_id: number
  abbrev: string
  team_name: string
  x: number
  y: number
}

const axisTick = { fontSize: 12, fill: '#64748b' }

/**
 * Every team's 5v5 offence (xGF/60) against defence (xGA/60). Defence is drawn with the
 * axis flipped so "up and right" is always good; league averages split the four styles.
 */
export default function TeamStyleChart() {
  const { scope } = useScope()
  const search = useScopeSearch()
  const navigate = useNavigate()
  const { data: teams } = useQuery({
    queryKey: ['leaderboard', 'teams', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamSeason[]>('/leaderboards/teams', scopeParams(scope), signal),
    placeholderData: keepPreviousData,
  })
  if (!teams) return null

  const points: Point[] = teams
    .filter((t) => t.xgf_per60_5v5 !== null && t.xga_per60_5v5 !== null)
    .map((t) => ({ team_id: t.team_id, abbrev: t.abbrev, team_name: t.team_name, x: t.xgf_per60_5v5!, y: t.xga_per60_5v5! }))
  if (points.length === 0) return null

  // league averages weighted by 5v5 time (rate x time = total xG), so a team with more
  // 5v5 minutes weighs more, same as summing the league's totals
  const toi = teams.reduce((a, t) => a + t.toi_5v5_seconds, 0)
  const avgX = teams.reduce((a, t) => a + (t.xgf_per60_5v5 ?? 0) * t.toi_5v5_seconds, 0) / toi
  const avgY = teams.reduce((a, t) => a + (t.xga_per60_5v5 ?? 0) * t.toi_5v5_seconds, 0) / toi
  // even ticks with one number format, a little room around the points
  const xAxis = niceAxis(Math.min(...points.map((p) => p.x)) - 0.05, Math.max(...points.map((p) => p.x)) + 0.05)
  const yAxis = niceAxis(Math.min(...points.map((p) => p.y)) - 0.05, Math.max(...points.map((p) => p.y)) + 0.05)
  const always = extremes(points, (p) => p.team_id, (p) => p.x, (p) => p.y)

  return (
    <Card
      title="How teams play at 5-on-5"
      subtitle="Chances created vs chances allowed per 60 minutes. Dashed lines are league average. Click a team."
    >
      <div>
        <ResponsiveContainer width="100%" height={420}>
          <ScatterChart margin={{ top: 20, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" />
            <XAxis
              type="number"
              dataKey="x"
              name="xGF/60"
              domain={xAxis.domain}
              ticks={xAxis.ticks}
              tickFormatter={xAxis.format}
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              label={{ value: 'Chances created (xGF/60) →', position: 'insideBottom', offset: -4, fontSize: 12, fill: '#64748b' }}
              height={40}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="xGA/60"
              domain={yAxis.domain}
              ticks={yAxis.ticks}
              tickFormatter={yAxis.format}
              reversed
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={56}
              label={{ value: 'Chances allowed (xGA/60), fewer ↑', angle: -90, position: 'insideLeft', offset: 12, fontSize: 12, fill: '#64748b', style: { textAnchor: 'middle' } }}
            />
            <ReferenceLine x={avgX} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'League avg', position: 'insideTopLeft', fontSize: 11, fill: '#64748b' }} />
            <ReferenceLine y={avgY} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'League avg', position: 'insideBottomRight', fontSize: 11, fill: '#64748b' }} />
            <Tooltip
              cursor={false}
              content={({ payload }) => {
                const p = payload?.[0]?.payload as Point | undefined
                if (!p) return null
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
                    <div className="font-semibold text-slate-900">{p.team_name}</div>
                    <div className="tabular-nums text-slate-600">xGF/60 {p.x.toFixed(2)} · xGA/60 {p.y.toFixed(2)}</div>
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
                const team = p as unknown as Point
                navigate({ pathname: `/teams/${team.team_id}`, search })
              }}
            >
            </Scatter>
            <ScatterLabels
              points={points.map((p) => ({ key: p.team_id, x: p.x, y: p.y, label: p.abbrev, priority: always.has(p.team_id) }))}
              corners={{ topRight: 'Good offence, good defence', topLeft: 'Defensive', bottomRight: 'Run-and-gun', bottomLeft: 'Struggling' }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
