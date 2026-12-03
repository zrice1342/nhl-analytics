import type { PlayerGame } from '../api/types'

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

export default function PlayerXgfChart({ games }: { games: PlayerGame[] }) {
  const data = rollingXgfPct(games)
  if (data.length === 0) return null

  return (
    <figure className="mb-6">
      <figcaption className="mb-2 text-sm font-semibold text-gray-700">
        5v5 xGF%, rolling {WINDOW} games
      </figcaption>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#e5e7eb" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#6b7280' }} tickLine={false} minTickGap={32} />
          <YAxis
            domain={[20, 80]}
            ticks={[20, 35, 50, 65, 80]}
            unit="%"
            width={44}
            tick={{ fontSize: 12, fill: '#6b7280' }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine y={50} stroke="#9ca3af" strokeDasharray="4 4" />
          <Tooltip
            formatter={(value) => [`${Number(value).toFixed(1)}%`, 'xGF%']}
            labelFormatter={(date) => `${WINDOW} games ending ${date}`}
          />
          <Line type="linear" dataKey="xgfPct" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  )
}
