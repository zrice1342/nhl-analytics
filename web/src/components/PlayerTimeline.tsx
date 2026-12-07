import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getJson } from '../api/client'
import { playerEventsQuery } from '../api/queries'
import type { PlayerGame, Scope } from '../api/types'
import { TONE_ARROW, changeTag, shortDate } from '../changes'
import { scopeParams } from '../hooks/useScope'
import Card from './Card'

type Metric = 'xgf' | 'points' | 'goals'
const METRICS: { id: Metric; label: string }[] = [
  { id: 'xgf', label: '5v5 xGF%' },
  { id: 'points', label: 'Points' },
  { id: 'goals', label: 'Goals vs xG' },
]
const XGF_WINDOW = 5
const TONE_STROKE = { good: '#059669', bad: '#e11d48', neutral: '#64748b' }

const day = (iso: string) => new Date(`${iso}T12:00:00`).getTime()
const dateTick = (t: number) => shortDate(new Date(t).toISOString().slice(0, 10))

interface Row {
  t: number
  a: number | null
  b?: number | null
}

/** rolling 5v5 xGF% from summed counts (games without NHL shift data are skipped) */
function rollingXgf(games: PlayerGame[]): Row[] {
  const known = games.filter((g) => g.xgf_5v5 !== null && g.xga_5v5 !== null)
  return known.slice(XGF_WINDOW - 1).map((g, i) => {
    const recent = known.slice(i, i + XGF_WINDOW)
    const xgf = recent.reduce((s, r) => s + (r.xgf_5v5 ?? 0), 0)
    const xga = recent.reduce((s, r) => s + (r.xga_5v5 ?? 0), 0)
    return { t: day(g.game_date), a: xgf + xga === 0 ? null : (xgf / (xgf + xga)) * 100 }
  })
}

function rollingPoints(games: PlayerGame[], window: number): Row[] {
  return games.slice(window - 1).map((g, i) => ({
    t: day(g.game_date),
    a: games.slice(i, i + window).reduce((s, r) => s + r.points, 0) / window,
  }))
}

function cumulativeGoals(games: PlayerGame[]): Row[] {
  let goals = 0
  let ixg = 0
  return games.map((g) => {
    goals += g.goals
    ixg += g.ixg
    return { t: day(g.game_date), a: goals, b: ixg }
  })
}

/**
 * The season in one chart, with a switch for what it shows, and a marker on each day a
 * change was announced for him (the This Week cards), so a jump in the line can be read
 * against "moved to the top line" or "more ice time".
 */
export default function PlayerTimeline({ playerId, scope }: { playerId: number; scope: Scope }) {
  const [metric, setMetric] = useState<Metric>('xgf')
  // same queryKey as PlayerGameLog: React Query dedupes, so this costs no extra request
  const { data: games } = useQuery({
    queryKey: ['player', playerId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<PlayerGame[]>(`/players/${playerId}/games`, scopeParams(scope), signal),
  })
  // changes are detected in the regular season only
  const { data: events } = useQuery({ ...playerEventsQuery(playerId, scope.season), enabled: scope.gameType === 2 })
  if (!games || games.length === 0) return null

  const pointsWindow = scope.gameType === 3 ? 4 : 10
  const seasonPpg = games.reduce((s, g) => s + g.points, 0) / games.length
  const data =
    metric === 'xgf' ? rollingXgf(games) : metric === 'points' ? rollingPoints(games, pointsWindow) : cumulativeGoals(games)
  const first = data[0]?.t
  const last = data.at(-1)?.t
  // markers inside the drawn range only; the newest card first in the list
  const markers =
    scope.gameType === 2 && first !== undefined && last !== undefined
      ? (events ?? []).filter((e) => day(e.first_seen) >= first && day(e.first_seen) <= last)
      : []

  const subtitle = {
    xgf: `Share of 5v5 expected goals while he's on the ice, rolling ${XGF_WINDOW} games. 50% is even.`,
    points: `Points per game, rolling ${pointsWindow} games. Dashed: his season average.`,
    goals: 'Season-to-date goals against expected goals (ixG). Goals pulling above ixG means he is finishing better than his chances.',
  }[metric]

  return (
    <Card
      title="Season timeline"
      subtitle={subtitle}
      actions={
        <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="What the chart shows">
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={metric === m.id}
              onClick={() => setMetric(m.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                metric === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      }
    >
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">Not enough games yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={dateTick}
              tick={{ fontSize: 12, fill: '#64748b' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              minTickGap={40}
            />
            <YAxis
              {...(metric === 'xgf'
                ? { domain: [20, 80], ticks: [20, 35, 50, 65, 80], unit: '%' }
                : { domain: [0, 'auto'], allowDecimals: metric === 'points' })}
              width={44}
              tick={{ fontSize: 12, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
            />
            {metric === 'xgf' && <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="4 4" />}
            {metric === 'points' && <ReferenceLine y={seasonPpg} stroke="#94a3b8" strokeDasharray="4 4" />}
            {markers.map((e) => {
              const { tone } = changeTag(e)
              return (
                <ReferenceLine
                  key={e.event_id}
                  x={day(e.first_seen)}
                  stroke={TONE_STROKE[tone]}
                  strokeOpacity={0.6}
                  strokeDasharray="2 3"
                  label={{ value: TONE_ARROW[tone], position: 'top', fontSize: 10, fill: TONE_STROKE[tone] }}
                />
              )
            })}
            <Tooltip
              cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
              contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
              labelFormatter={(t) => `Through ${dateTick(Number(t))}`}
              formatter={(value, name) => {
                const v = Number(value)
                if (metric === 'xgf') return [`${v.toFixed(1)}%`, 'xGF%']
                if (metric === 'points') return [v.toFixed(2), 'Points / game']
                return [name === 'Goals' ? v : v.toFixed(1), name]
              }}
            />
            {metric === 'goals' && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />}
            <Line
              name={metric === 'goals' ? 'Goals' : undefined}
              type={metric === 'goals' ? 'stepAfter' : 'linear'}
              dataKey="a"
              stroke="#2370cd"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {metric === 'goals' && (
              // dashed + gray: expected is the baseline, so identity isn't colour alone
              <Line
                name="Expected (ixG)"
                type="linear"
                dataKey="b"
                stroke="#64748b"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      )}
      {markers.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
          {markers.map((e) => {
            const { label, tone } = changeTag(e)
            return (
              <li key={e.event_id}>
                <Link to={`/events/${e.event_id}`} className="hover:underline">
                  <span style={{ color: TONE_STROKE[tone] }} aria-hidden>
                    {TONE_ARROW[tone]}{' '}
                  </span>
                  {shortDate(e.first_seen)} {label}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
