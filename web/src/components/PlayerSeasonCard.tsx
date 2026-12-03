import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerSeason } from '../api/types'
import { SEASON, SEASON_LABEL, dec, pct, signed, signedPct, toi } from '../format'
import Card from './Card'
import Tooltip from './Tooltip'

interface Stat {
  label: string
  description?: string
  render: (s: PlayerSeason) => string | number
}

const SCORING: Stat[] = [
  { label: 'GP', render: (s) => s.gp },
  { label: 'Goals', render: (s) => s.goals },
  { label: 'Assists', render: (s) => s.assists },
  { label: 'Points', render: (s) => s.points },
  {
    label: 'TOI / GP',
    description: 'Average time on ice per game, all situations (minutes:seconds).',
    render: (s) => toi(s.toi_seconds / s.gp),
  },
  {
    label: 'P/60',
    description: 'Points per 60 minutes of total ice time.',
    render: (s) => dec(s.points_per60),
  },
]

const ANALYTICS: Stat[] = [
  {
    label: 'ixG',
    description: "Individual expected goals: the summed xG of the player's own unblocked shots (all situations).",
    render: (s) => dec(s.ixg, 1),
  },
  {
    label: 'G − xG',
    description: 'Goals minus ixG. Positive means he scored more than his chances predicted; mostly noise in one season.',
    render: (s) => signed(s.goals_above_xg),
  },
  {
    label: 'CF%',
    description: "His team's share of 5v5 shot attempts while he's on the ice. 50% is even.",
    render: (s) => pct(s.cf_pct_5v5),
  },
  {
    label: 'xGF%',
    description: "His team's share of 5v5 expected goals while he's on the ice. Weights each shot by its quality.",
    render: (s) => pct(s.xgf_pct_5v5),
  },
  {
    label: 'CF% rel',
    description: "On-ice CF% minus his team's CF% with him off the ice, in games he played.",
    render: (s) => signedPct(s.cf_pct_rel_5v5),
  },
  {
    label: 'xGF% rel',
    description: "On-ice xGF% minus his team's xGF% with him off the ice. Positive means his team is better with him out there.",
    render: (s) => signedPct(s.xgf_pct_rel_5v5),
  },
]

function StatGrid({ title, stats, row }: { title: string; stats: Stat[]; row: PlayerSeason }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</h3>
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100">
            <dt className="text-xs text-slate-500">
              {s.description ? (
                <Tooltip text={s.description}>
                  {s.label}
                </Tooltip>
              ) : (
                s.label
              )}
            </dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{s.render(row)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export default function PlayerSeasonCard({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  // one request for every season/game type; the toggle just picks a row, so switching is instant
  const { data, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'seasons'],
    queryFn: ({ signal }) => getJson<PlayerSeason[]>(`/players/${playerId}/seasons`, {}, signal),
  })

  const title = `${SEASON_LABEL} ${gameType === 3 ? 'playoffs' : 'regular season'}`

  if (error) return <p className="text-red-600">Failed to load season totals: {error.message}</p>
  if (isPending) return <Card title={title}><p className="text-sm text-slate-500">Loading…</p></Card>

  const row = data.find((s) => s.season === SEASON && s.game_type === gameType)
  if (!row) {
    return (
      <Card title={title}>
        <p className="text-sm text-slate-500">{gameType === 3 ? 'No playoff games.' : 'No regular-season games.'}</p>
      </Card>
    )
  }

  return (
    <Card title={title} subtitle={row.teams}>
      <div className="space-y-4">
        <StatGrid title="Scoring" stats={SCORING} row={row} />
        <StatGrid title="Shot quality & 5v5 on-ice" stats={ANALYTICS} row={row} />
      </div>
    </Card>
  )
}
