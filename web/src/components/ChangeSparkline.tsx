import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ChangeEvent } from '../api/types'
import { METRIC_LABELS, metricValue, shortDate } from '../changes'

const day = (iso: string) => new Date(`${iso}T12:00:00`).getTime()

// metrics whose `before` is a level the line can be compared with
const HAS_BEFORE = new Set(['toi5', 'pp_share', 'xgf_pct', 'xgf60', 'xga60', 'starter_share'])

/**
 * The metric's trailing-10-game value, game by game, up to the day the change was
 * announced: the shaded band is the 10 games the card is about, the dashed line where he
 * was before them. Needs 3+ points (games without NHL shift data leave gaps).
 */
export default function ChangeSparkline({ event, height = 220 }: { event: ChangeEvent; height?: number }) {
  const series = event.detail.series ?? []
  if (series.length < 3) return null
  const data = series.map(([date, value]) => ({ t: day(date), value }))
  const before = HAS_BEFORE.has(event.metric) ? event.before : null
  const fmt = (v: number) => metricValue(event.metric, v)

  return (
    <figure>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#e2e8f0" vertical={false} />
          {event.window_start && (
            // the line may start inside the window (games without shift data): clamp to it
            <ReferenceArea
              x1={Math.max(day(event.window_start), data[0].t)}
              x2={day(event.first_seen)}
              fill="#0ea5e9"
              fillOpacity={0.08}
            />
          )}
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(t: number) => shortDate(new Date(t).toISOString().slice(0, 10))}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={{ stroke: '#cbd5e1' }}
            minTickGap={40}
          />
          <YAxis
            domain={['auto', 'auto']}
            tickFormatter={fmt}
            width={48}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
          />
          {before !== null && (
            <ReferenceLine
              y={before}
              stroke="#94a3b8"
              strokeDasharray="4 4"
              label={{ value: `before ${fmt(before)}`, position: 'insideBottomLeft', fontSize: 11, fill: '#64748b' }}
            />
          )}
          <Tooltip
            cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
            contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
            formatter={(value) => [fmt(Number(value)), 'Last 10 games']}
            labelFormatter={(t) => `Through ${shortDate(new Date(Number(t)).toISOString().slice(0, 10))}`}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="#2370cd"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="mt-2 text-xs text-slate-500">
        {METRIC_LABELS[event.metric] ?? event.metric}, over the trailing 10 games. Shaded: the 10 games this change is about.
      </figcaption>
    </figure>
  )
}
