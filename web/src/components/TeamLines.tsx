import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { teamEventsQuery } from '../api/queries'
import type { Scope, UnitSeason } from '../api/types'
import { useUnits } from '../hooks/useUnits'
import { useSeasons } from '../seasons'
import Card from './Card'
import { unitPlayersKey } from '../changes'
import UnitTable from './UnitTable'

export default function TeamLines({ teamId, scope }: { teamId: number; scope: Scope }) {
  // raw text so the box can be emptied while typing (same pattern as the skater leaderboard)
  const [minToiInput, setMinToiInput] = useState('')
  const defaultMin = scope.gameType === 3 ? 10 : 30
  const minToi = minToiInput === '' ? defaultMin : Math.max(0, Math.floor(Number(minToiInput) || 0))

  const even = useUnits(teamId, scope, minToi)
  // "New" on a line the This Week feed announced (newest season only)
  const latest = useSeasons()[0].season
  const current = scope.gameType === 2 && scope.season === latest
  const { data: events } = useQuery({ ...teamEventsQuery(teamId, scope.season), enabled: current })
  const newUnits = new Map(
    (current ? (events ?? []) : [])
      .filter((e) => e.change_type === 'lines' && e.entity_type === 'team' && e.state === 'active' && e.detail.lines_now)
      .map((e) => [unitPlayersKey(e.detail.lines_now!), e.event_id]),
  )

  if (even.error) return <p className="text-red-600">Failed to load lines: {even.error.message}</p>

  const filter = (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      Min TOI together
      <input
        type="number"
        min={0}
        step={10}
        placeholder={String(defaultMin)}
        value={minToiInput}
        onChange={(e) => setMinToiInput(e.target.value)}
        className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-900 tabular-nums focus:outline-2 focus:outline-sky-500"
      />
      <span className="text-slate-400">min</span>
    </label>
  )

  const byType = (data: UnitSeason[] | undefined, type: UnitSeason['unit_type']) => data?.filter((u) => u.unit_type === type) ?? []
  const loading = <p className="px-5 pb-5 text-sm text-slate-500">Loading…</p>

  return (
    <div className="space-y-6">
      <Card flush title="Forward lines" subtitle="5-on-5 trios by time on ice together, from NHL shift data" actions={filter}>
        {even.isPending ? loading : (
          <UnitTable units={byType(even.data, 'F')} newUnits={newUnits} emptyText={`No line has ${minToi}+ minutes together.`} />
        )}
      </Card>
      <Card flush title="Defence pairs" subtitle="5-on-5 pairs by time on ice together">
        {even.isPending ? loading : (
          <UnitTable units={byType(even.data, 'D')} emptyText={`No pair has ${minToi}+ minutes together.`} />
        )}
      </Card>
    </div>
  )
}
