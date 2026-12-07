import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getJson } from '../api/client'
import { playerEventsQuery } from '../api/queries'
import type { ChangeEvent, ChangeType, PlayerGame, Scope } from '../api/types'
import { changeTag, shortDate } from '../changes'
import { scopeParams } from '../hooks/useScope'
import Card from './Card'

type Metric = 'xgf' | 'points' | 'goals'
const METRICS: { id: Metric; label: string }[] = [
  { id: 'xgf', label: '5v5 xGF%' },
  { id: 'points', label: 'Points' },
  { id: 'goals', label: 'Goals vs xG' },
]
const XGF_WINDOW = 5
// the changes each view can explain
const RELEVANT: Record<Metric, ChangeType[]> = {
  xgf: ['role', 'lines', 'play'],
  points: ['streak'],
  goals: ['finishing'],
}
const MARKER = '#64748b'
const DAY = 24 * 3600 * 1000
// labels closer than this many days stack instead of overlapping
const STACK_DAYS = 16
const LABEL_H = 14

const day = (iso: string) => new Date(`${iso}T12:00:00`).getTime()
const dateTick = (t: number) => shortDate(new Date(t).toISOString().slice(0, 10))

/** every two weeks from the first game */
function fortnightTicks(first: number, last: number): number[] {
  const ticks: number[] = []
  for (let t = first; t <= last; t += 14 * DAY) ticks.push(t)
  return ticks
}

/** each marker's label row: 0 at the top line, one row down per nearby earlier label */
function stackLevels(events: ChangeEvent[]): Map<string, number> {
  const levels = new Map<string, number>()
  const placed: { t: number; level: number }[] = []
  for (const e of [...events].sort((a, b) => a.first_seen.localeCompare(b.first_seen))) {
    const t = day(e.first_seen)
    const taken = new Set(placed.filter((p) => t - p.t < STACK_DAYS * DAY).map((p) => p.level))
    let level = 0
    while (taken.has(level)) level++
    levels.set(e.event_id, level)
    placed.push({ t, level })
  }
  return levels
}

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
  const navigate = useNavigate()
  if (!games || games.length === 0) return null

  const pointsWindow = scope.gameType === 3 ? 4 : 10
  const seasonPpg = games.reduce((s, g) => s + g.points, 0) / games.length
  const data =
    metric === 'xgf' ? rollingXgf(games) : metric === 'points' ? rollingPoints(games, pointsWindow) : cumulativeGoals(games)
  // one date axis for every view: first game to latest, so markers never move
  const first = day(games[0].game_date)
  const last = Math.max(day(games[games.length - 1].game_date), first + DAY)
  const markers =
    scope.gameType === 2
      ? (events ?? []).filter(
          (e) => RELEVANT[metric].includes(e.change_type) && day(e.first_seen) >= first && day(e.first_seen) <= last,
        )
      : []
  const levels = stackLevels(markers)
  const rows = Math.max(0, ...levels.values()) + (markers.length ? 1 : 0)

  const subtitle = {
    xgf: `Share of 5v5 expected goals while he's on the ice, rolling ${XGF_WINDOW} games. 50% is even.`,
    points: `Points per game, rolling ${pointsWindow} games. Dashed: his season average.`,
    goals: 'Season-to-date goals vs expected goals (ixG). Goals above ixG: finishing better than his chances.',
  }[metric]

  return (
    <Card title="Season timeline">
      {/* the switch sits above the chart, in the same place in every view */}
      <div className="mb-3 space-y-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="What the chart shows">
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
        <p className="text-sm text-slate-500">{subtitle}</p>
      </div>
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">Not enough games yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={data} margin={{ top: 10 + rows * LABEL_H, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={[first, last]}
              ticks={fortnightTicks(first, last)}
              interval={0}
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
              const t = day(e.first_seen)
              const level = levels.get(e.event_id) ?? 0
              // labels near the right edge run leftwards so they stay inside the chart
              const anchor = t > first + (last - first) * 0.75 ? 'end' : 'start'
              return (
                <ReferenceLine
                  key={e.event_id}
                  x={t}
                  stroke={MARKER}
                  strokeOpacity={0.7}
                  strokeDasharray="2 3"
                  label={(props: { viewBox?: { x?: number; y?: number } }) => (
                    <text
                      x={(props.viewBox?.x ?? 0) + (anchor === 'start' ? 3 : -3)}
                      y={(props.viewBox?.y ?? 0) - 4 - (rows - 1 - level) * LABEL_H}
                      textAnchor={anchor}
                      fontSize={11}
                      fill="#334155"
                      className="cursor-pointer hover:underline"
                      onClick={() => navigate(`/events/${e.event_id}`)}
                    >
                      {changeTag(e).label}, {shortDate(e.first_seen)}
                    </text>
                  )}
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
    </Card>
  )
}
