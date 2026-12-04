import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerSituation, Situation } from '../api/types'
import { dec, pct } from '../format'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import Tooltip from './Tooltip'

const ROW_LABELS: Record<Situation, { label: string; description?: string }> = {
  all: { label: 'All situations' },
  '5v5': { label: '5-on-5', description: GLOSSARY.sit5v5 },
  pp: { label: 'Power play', description: GLOSSARY.sitPp },
  pk: { label: 'Penalty kill', description: GLOSSARY.sitPk },
  other: { label: 'Other', description: GLOSSARY.sitOther },
}

interface Column {
  label: string
  description?: string
  render: (s: PlayerSituation) => string | number
}

const COLUMNS: Column[] = [
  { label: 'TOI', description: GLOSSARY.sitToi, render: (s) => Math.round(s.toi_seconds / 60) },
  { label: 'G', render: (s) => s.goals },
  { label: 'A1', description: GLOSSARY.primaryAssists, render: (s) => s.primary_assists },
  { label: 'P', render: (s) => s.points },
  { label: 'P/60', description: GLOSSARY.sitPointsPer60, render: (s) => dec(s.points_per60) },
  { label: 'ixG/60', description: GLOSSARY.sitIxgPer60, render: (s) => dec(s.ixg_per60) },
  { label: 'xGF/60', description: GLOSSARY.onIceXgfPer60, render: (s) => dec(s.xgf_per60) },
  { label: 'xGA/60', description: GLOSSARY.onIceXgaPer60, render: (s) => dec(s.xga_per60) },
  { label: 'xGF%', description: GLOSSARY.sitXgf, render: (s) => pct(s.xgf_pct) },
]

// A fixed 5-row breakdown, not a list: the row order (all, then each situation) is the
// point, so it isn't sortable.
export default function PlayerSituations({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  const { data, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'situations', gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerSituation[]>(`/players/${playerId}/situations`, { game_type: gameType }, signal),
  })

  if (error) return <p className="text-red-600">Failed to load situations: {error.message}</p>
  if (isPending) return <Card title="By situation"><p className="text-sm text-slate-500">Loading…</p></Card>
  if (data.length === 0) return null

  return (
    <Card
      flush
      title="By situation"
      subtitle="Scoring and on-ice play at even strength, on the power play and on the penalty kill. Per-60 rates use games with NHL shift data."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2.5 pl-5 pr-4 text-left font-medium">Situation</th>
              {COLUMNS.map((c) => (
                <th key={c.label} className="whitespace-nowrap py-2.5 pr-5 text-right font-medium">
                  {c.description ? <Tooltip text={c.description}>{c.label}</Tooltip> : c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((s) => {
              const row = ROW_LABELS[s.situation]
              return (
                <tr
                  key={s.situation}
                  className={`border-b border-slate-100 last:border-0 ${s.situation === 'all' ? 'bg-slate-50 font-semibold' : ''}`}
                >
                  <td className="whitespace-nowrap py-2 pl-5 pr-4 text-slate-900">
                    {row.description ? <Tooltip text={row.description}>{row.label}</Tooltip> : row.label}
                  </td>
                  {COLUMNS.map((c) => (
                    <td key={c.label} className="py-2 pr-5 text-right tabular-nums text-slate-700">
                      {c.render(s)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
