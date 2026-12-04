import type { TeamSeason } from '../api/types'
import { dec, pct, signed } from '../format'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import StatGrid, { type Stat } from './StatGrid'

const RESULTS: Stat<TeamSeason>[] = [
  { label: 'Record', description: GLOSSARY.record, render: (t) => `${t.wins}-${t.losses}-${t.ot_losses}` },
  { label: 'Points', render: (t) => t.points },
  { label: 'P%', description: GLOSSARY.pointPct, render: (t) => dec(t.point_pct, 3) },
  { label: 'GF / GP', render: (t) => dec(t.goals_for_per_game) },
  { label: 'GA / GP', render: (t) => dec(t.goals_against_per_game) },
  { label: 'Goal diff', render: (t) => signed(t.goal_diff, 0) },
]

const PLAY: Stat<TeamSeason>[] = [
  {
    label: 'PP%',
    description: GLOSSARY.ppPct,
    render: (t) => `${pct(t.pp_pct)}`,
  },
  { label: 'PK%', description: GLOSSARY.pkPct, render: (t) => pct(t.pk_pct) },
  { label: 'CF%', description: GLOSSARY.teamCf, render: (t) => pct(t.cf_pct_5v5) },
  { label: 'xGF%', description: GLOSSARY.teamXgf, render: (t) => pct(t.xgf_pct_5v5), note: (t) => `adjusted ${pct(t.sva_xgf_pct_5v5)}` },
  {
    label: 'PDO',
    description: GLOSSARY.pdo,
    render: (t) => (t.pdo_5v5 === null ? '–' : (t.pdo_5v5 * 100).toFixed(1)),
  },
  { label: 'Goalie GSAx', description: GLOSSARY.teamGsax, render: (t) => signed(t.gsax) },
]

export default function TeamSeasonCard({ season, title }: { season: TeamSeason | undefined; title: string }) {
  if (!season) {
    return (
      <Card title={title}>
        <p className="text-sm text-slate-500">No games.</p>
      </Card>
    )
  }
  return (
    <Card title={title} subtitle={`${season.pp_goals} PP goals on ${season.pp_opportunities} opportunities`}>
      <div className="space-y-4">
        <StatGrid title="Results" stats={RESULTS} row={season} />
        <StatGrid title="Special teams & 5v5" stats={PLAY} row={season} />
      </div>
    </Card>
  )
}
