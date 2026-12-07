import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GoalieSeason, Scope } from '../api/types'
import { dec, pct, signed, svPct, toi } from '../format'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import DownloadCard from './DownloadCard'
import StatGrid, { type Stat } from './StatGrid'
import { seasonLabel } from '../seasons'

const RESULTS: Stat<GoalieSeason>[] = [
  { label: 'GP', render: (g) => g.gp },
  { label: 'Starts', description: GLOSSARY.starts, render: (g) => g.starts },
  { label: 'Record', description: GLOSSARY.goalieRecord, render: (g) => `${g.wins}-${g.losses}-${g.ot_losses}` },
  { label: 'SV%', description: GLOSSARY.savePct, render: (g) => svPct(g.save_pct) },
  { label: 'GAA', description: GLOSSARY.gaa, render: (g) => dec(g.gaa) },
  { label: 'TOI / GP', description: GLOSSARY.toiPerGame, render: (g) => toi(g.toi_seconds / g.gp) },
]

const QUALITY: Stat<GoalieSeason>[] = [
  { label: 'GSAx', description: GLOSSARY.gsax, render: (g) => signed(g.gsax) },
  { label: 'GSAx/60', description: GLOSSARY.gsaxPer60, render: (g) => signed(g.gsax_per60, 2) },
  { label: 'xGA/60', description: GLOSSARY.xgaPer60Goalie, render: (g) => dec(g.xga_per60) },
  { label: '5v5 SV%', description: GLOSSARY.savePct5v5, render: (g) => svPct(g.save_pct_5v5) },
  { label: '5v5 GSAx', description: GLOSSARY.gsax5v5, render: (g) => signed(g.gsax_5v5) },
  { label: 'PK GSAx', description: GLOSSARY.gsaxPk, render: (g) => signed(g.gsax_pk) },
]

const DANGER: Stat<GoalieSeason>[] = [
  { label: 'Low-danger SV%', description: GLOSSARY.savePctLow, render: (g) => svPct(g.save_pct_low) },
  { label: 'Mid-danger SV%', description: GLOSSARY.savePctMed, render: (g) => svPct(g.save_pct_med) },
  {
    label: 'High-danger SV%',
    description: GLOSSARY.savePctHigh,
    render: (g) => svPct(g.save_pct_high),
    note: (g) => `${g.shots_against_high} shots`,
  },
  { label: 'High-danger GSAx', description: GLOSSARY.gsaxHigh, render: (g) => signed(g.gsax_high) },
]

const CONSISTENCY: Stat<GoalieSeason>[] = [
  {
    label: 'Quality starts',
    description: GLOSSARY.qualityStarts,
    render: (g) => pct(g.quality_start_pct),
    note: (g) => `${g.quality_starts} of ${g.starts}`,
  },
  { label: 'Really bad starts', description: GLOSSARY.reallyBadStarts, render: (g) => g.really_bad_starts },
  { label: 'Volatility', description: GLOSSARY.goalieVolatility, render: (g) => dec(g.volatility) },
  { label: 'Streakiness', description: GLOSSARY.gsaxStreakiness, render: (g) => signed(g.gsax_streakiness) },
  { label: 'Swing per start', description: GLOSSARY.gsaxPerStartSd, render: (g) => (g.gsax_per_start_sd === null ? '–' : `±${g.gsax_per_start_sd.toFixed(2)}`) },
]

export default function GoalieSeasonCard({ playerId, scope }: { playerId: number; scope: Scope }) {
  // one request for every season/game type; the toggle just picks a row
  const { data, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'goalie-seasons'],
    queryFn: ({ signal }) => getJson<GoalieSeason[]>(`/players/${playerId}/goalie-seasons`, {}, signal),
  })

  const title = `${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`

  if (error) return <p className="text-red-600">Failed to load season totals: {error.message}</p>
  if (isPending) return <Card title={title}><p className="text-sm text-slate-500">Loading…</p></Card>

  const row = data.find((s) => s.season === scope.season && s.game_type === scope.gameType)
  if (!row) {
    return (
      <Card title={title}>
        <p className="text-sm text-slate-500">{scope.gameType === 3 ? 'No playoff games.' : 'No regular-season games.'}</p>
      </Card>
    )
  }

  return (
    <Card
      title={title}
      subtitle={`${row.teams} · ${row.saves} saves on ${row.shots_against} shots · ${dec(row.xga, 1)} expected goals against`}
      // a goalie card needs 10 games (cards/data.py GOALIE_MIN_GP)
      actions={<DownloadCard kind="goalie" id={playerId} scope={scope} available={row.gp >= 10} />}
    >
      <div className="space-y-4">
        <StatGrid title="Results" stats={RESULTS} row={row} />
        <StatGrid title="Shot quality (goals saved above expected)" stats={QUALITY} row={row} />
        <StatGrid title="By shot danger" stats={DANGER} row={row} />
        <StatGrid title="Consistency (starts)" stats={CONSISTENCY} row={row} />
      </div>
    </Card>
  )
}
