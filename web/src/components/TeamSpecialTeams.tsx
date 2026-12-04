import type { GameType, TeamSeason, UnitSeason } from '../api/types'
import { dec, pct } from '../format'
import { GLOSSARY } from '../glossary'
import { useUnits } from '../hooks/useUnits'
import Card from './Card'
import StatGrid, { type Stat } from './StatGrid'
import UnitTable from './UnitTable'

// special-teams units split up far more than lines (a team's top PK unit may have
// ~45 minutes together), so they get a lower threshold than 5-on-5 lines
const minToiFor = (gameType: GameType) => (gameType === 3 ? 3 : 10)

const SUMMARY: Stat<TeamSeason>[] = [
  { label: 'PP%', description: GLOSSARY.ppPct, render: (t) => pct(t.pp_pct) },
  { label: 'PP goals', render: (t) => t.pp_goals },
  { label: 'Power plays', render: (t) => t.pp_opportunities },
  { label: 'PP xGF/60', description: GLOSSARY.ppUnitXgfPer60, render: (t) => dec(t.pp_xgf_per60) },
  { label: 'PK%', description: GLOSSARY.pkPct, render: (t) => pct(t.pk_pct) },
  { label: 'Times shorthanded', render: (t) => t.times_shorthanded },
]

interface Props {
  teamId: number
  gameType: GameType
  season: TeamSeason | undefined
}

export default function TeamSpecialTeams({ teamId, gameType, season }: Props) {
  const minToi = minToiFor(gameType)
  const { data, error, isPending } = useUnits(teamId, gameType, minToi)

  if (error) return <p className="text-red-600">Failed to load units: {error.message}</p>

  const byType = (type: UnitSeason['unit_type']) => data?.filter((u) => u.unit_type === type) ?? []
  const loading = <p className="px-5 pb-5 text-sm text-slate-500">Loading…</p>

  return (
    <>
      {season && (
        <Card title="Special teams">
          <StatGrid title="Power play & penalty kill" stats={SUMMARY} row={season} />
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card flush title="Power-play units" subtitle={`All skaters on the ice together · ${minToi}+ minutes`}>
          {isPending ? loading : (
            <UnitTable units={byType('PP')} gameType={gameType} variant="pp" emptyText="No power-play unit with enough time together." />
          )}
        </Card>
        <Card flush title="Penalty-kill units" subtitle={`All skaters on the ice together · ${minToi}+ minutes`}>
          {isPending ? loading : (
            <UnitTable units={byType('PK')} gameType={gameType} variant="pk" emptyText="No penalty-kill unit with enough time together." />
          )}
        </Card>
      </div>
    </>
  )
}
