import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { shortDate } from '../changes'

export interface XgPoint {
  date: string
  xgf: number
  xga: number
}

/** rolling xGF% from summed counts over the window (not an average of per-game percentages) */
function rollingXgfPct(points: XgPoint[], window: number) {
  return points.slice(window - 1).map((p, i) => {
    const recent = points.slice(i, i + window)
    const xgf = recent.reduce((sum, r) => sum + r.xgf, 0)
    const xga = recent.reduce((sum, r) => sum + r.xga, 0)
    return { date: p.date, xgfPct: xgf + xga === 0 ? null : (xgf / (xgf + xga)) * 100 }
  })
}

interface XgfTrendChartProps {
  points: XgPoint[]
  window: number
  height?: number
}

export default function XgfTrendChart({ points, window, height = 260 }: XgfTrendChartProps) {
  const data = rollingXgfPct(points, window)
  if (data.length === 0) {
    return <p className="text-sm text-slate-500">Not enough games for a {window}-game window.</p>
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="#e2e8f0" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={shortDate}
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
          labelFormatter={(date) => `${window} games ending ${shortDate(String(date))}`}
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
  )
}
