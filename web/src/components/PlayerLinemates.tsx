import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, UnitSeason } from '../api/types'
import Card from './Card'
import UnitTable from './UnitTable'
import { scopeParams } from '../hooks/useScope'

const TOP_N = 5

export default function PlayerLinemates({ playerId, scope }: { playerId: number; scope: Scope }) {
  const { data: units, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'linemates', scope.season, scope.gameType],
    queryFn: ({ signal }) =>
      getJson<UnitSeason[]>(`/players/${playerId}/linemates`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load linemates: {error.message}</p>
  if (isPending) return <Card title="Most common linemates"><p className="text-sm text-slate-500">Loading…</p></Card>
  if (units.length === 0) {
    return (
      <Card title="Most common linemates">
        <p className="text-sm text-slate-500">No line data: linemates need NHL shift data and at least a minute together.</p>
      </Card>
    )
  }

  const isDefence = units[0].unit_type === 'D'

  return (
    <Card
      flush
      title="Most common linemates"
      subtitle={`His top ${TOP_N} 5v5 ${isDefence ? 'defence partners' : 'lines'} by time on ice together`}
    >
      <UnitTable
        units={units.slice(0, TOP_N)}
        hidePlayerId={playerId}
        emptyText="No linemates with shift data."
      />
    </Card>
  )
}
