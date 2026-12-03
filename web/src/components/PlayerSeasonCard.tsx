import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerSeason } from '../api/types'
import { SEASON, SEASON_LABEL, dec, pct, signed, signedPct, toi } from '../format'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import StatGrid, { type Stat } from './StatGrid'

const SCORING: Stat<PlayerSeason>[] = [
  { label: 'GP', render: (s) => s.gp },
  { label: 'Goals', render: (s) => s.goals },
  { label: 'Assists', render: (s) => s.assists },
  { label: 'Points', render: (s) => s.points },
  {
    label: 'TOI / GP',
    description: GLOSSARY.toiPerGame,
    render: (s) => toi(s.toi_seconds / s.gp),
  },
  {
    label: 'P/60',
    description: GLOSSARY.pointsPer60,
    render: (s) => dec(s.points_per60),
  },
]

const ANALYTICS: Stat<PlayerSeason>[] = [
  {
    label: 'ixG',
    description: GLOSSARY.ixg,
    render: (s) => dec(s.ixg, 1),
  },
  {
    label: 'G − xG',
    description: GLOSSARY.goalsAboveXg,
    render: (s) => signed(s.goals_above_xg),
  },
  {
    label: 'CF%',
    description: GLOSSARY.playerCf,
    render: (s) => pct(s.cf_pct_5v5),
  },
  {
    label: 'xGF%',
    description: GLOSSARY.playerXgf,
    render: (s) => pct(s.xgf_pct_5v5),
  },
  {
    label: 'CF% rel',
    description: GLOSSARY.playerCfRel,
    render: (s) => signedPct(s.cf_pct_rel_5v5),
  },
  {
    label: 'xGF% rel',
    description: GLOSSARY.playerXgfRel,
    render: (s) => signedPct(s.xgf_pct_rel_5v5),
  },
]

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
