import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import {
  CartesianGrid,
  LabelList,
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
import Card from './Card'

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
  const pad = (v: number[]) => [Math.floor((Math.min(...v) - 0.1) * 10) / 10, Math.ceil((Math.max(...v) + 0.1) * 10) / 10]
  const [xMin, xMax] = pad(points.map((p) => p.x))
  const [yMin, yMax] = pad(points.map((p) => p.y))

  const corner = 'pointer-events-none absolute text-xs font-medium text-slate-400'
  return (
    <Card
      title="How teams play at 5-on-5"
      subtitle="Chances created vs chances allowed per 60 minutes. Dashed lines are league average. Click a team."
    >
      <div className="relative">
        <span className={`${corner} right-3 top-1`}>Good offence, good defence</span>
        <span className={`${corner} left-14 top-1`}>Defensive</span>
        <span className={`${corner} bottom-8 right-3`}>Run-and-gun</span>
        <span className={`${corner} bottom-8 left-14`}>Struggling</span>
        <ResponsiveContainer width="100%" height={420}>
          <ScatterChart margin={{ top: 20, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" />
            <XAxis
              type="number"
              dataKey="x"
              name="xGF/60"
              domain={[xMin, xMax]}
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
              domain={[yMin, yMax]}
              reversed
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={56}
              label={{ value: 'Chances allowed (xGA/60), fewer ↑', angle: -90, position: 'insideLeft', offset: 12, fontSize: 12, fill: '#64748b', style: { textAnchor: 'middle' } }}
            />
            <ReferenceLine x={avgX} stroke="#94a3b8" strokeDasharray="4 4" />
            <ReferenceLine y={avgY} stroke="#94a3b8" strokeDasharray="4 4" />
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
              <LabelList dataKey="abbrev" position="top" offset={6} fontSize={11} fill="#334155" />
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
