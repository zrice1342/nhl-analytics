import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, UnitSeason } from '../api/types'
import Card from './Card'
import UnitTable from './UnitTable'

export default function TeamLines({ teamId, gameType }: { teamId: number; gameType: GameType }) {
  // raw text so the box can be emptied while typing (same pattern as the skater leaderboard)
  const [minToiInput, setMinToiInput] = useState('')
  const defaultMin = gameType === 3 ? 10 : 30
  const minToi = minToiInput === '' ? defaultMin : Math.max(0, Math.floor(Number(minToiInput) || 0))

  const { data: units, error, isPending } = useQuery({
    queryKey: ['team', teamId, 'lines', gameType, minToi],
    queryFn: ({ signal }) =>
      getJson<UnitSeason[]>(
        `/teams/${teamId}/lines`,
        { game_type: gameType, min_toi_5v5_minutes: minToi },
        signal,
      ),
    placeholderData: keepPreviousData,
  })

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

  if (error) return <p className="text-red-600">Failed to load lines: {error.message}</p>

  const forwards = units?.filter((u) => u.unit_type === 'F') ?? []
  const defence = units?.filter((u) => u.unit_type === 'D') ?? []

  return (
    <div className="space-y-6">
      <Card
        flush
        title="Forward lines"
        subtitle="5v5 trios by time on ice together, from NHL shift data"
        actions={filter}
      >
        {isPending ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Loading lines…</p>
        ) : (
          <UnitTable units={forwards} gameType={gameType} emptyText={`No line has ${minToi}+ minutes together.`} />
        )}
      </Card>
      <Card flush title="Defence pairs" subtitle="5v5 pairs by time on ice together">
        {isPending ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Loading pairs…</p>
        ) : (
          <UnitTable units={defence} gameType={gameType} emptyText={`No pair has ${minToi}+ minutes together.`} />
        )}
      </Card>
    </div>
  )
}
