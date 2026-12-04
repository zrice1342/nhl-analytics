import { ApiError } from '../api/client'
import type { GameType } from '../api/types'
import { usePercentiles } from '../hooks/usePercentiles'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import PercentileBars from './PercentileBars'
import Tooltip from './Tooltip'

export default function PlayerPercentiles({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  const { data, error, isPending } = usePercentiles(playerId, gameType)
  const title = <Tooltip text={GLOSSARY.percentiles}>How he ranks</Tooltip>

  if (error instanceof ApiError && error.status === 404) return null
  if (error) return <p className="text-red-600">Failed to load rankings: {error.message}</p>
  if (isPending) return <Card title={title}><p className="text-sm text-slate-500">Loading…</p></Card>

  return (
    <Card title={title} subtitle={`Percentile vs ${data.group_size} ${data.group} · 100 = best`}>
      <PercentileBars stats={data.stats} />
    </Card>
  )
}
