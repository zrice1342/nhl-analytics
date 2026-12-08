import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { breakdownQuery } from '../api/queries'
import type { Scope, ScoringBreakdown } from '../api/types'
import {
  actualExplain,
  actualLabel,
  actualTotal,
  baselineCaption,
  baselineExplain,
  baselineLabel,
  baselineTotal,
  breakdownBars,
  breakdownHeadline,
  sustainableTotal,
} from '../scoringBreakdown'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import DownloadCard from './DownloadCard'
import Waterfall from './Waterfall'

type Baseline = ScoringBreakdown['baseline_type']

const TITLE = 'Scoring breakdown'

/**
 * Why he has the points he has: a waterfall from a baseline (his own past pace, or an
 * average player at his position) through ice time, chances, finishing and involvement
 * to his actual points, with a sustainable pace marked.
 */
export default function PlayerScoringBreakdown({ playerId, scope }: { playerId: number; scope: Scope }) {
  const [choice, setChoice] = useState<Baseline | null>(null)
  const { data, error, isPending } = useQuery(breakdownQuery(playerId, scope.season))

  if (error) return <Card title={TITLE}><p className="text-sm text-red-600">Failed to load: {error.message}</p></Card>
  if (isPending) return <Card title={TITLE}><div className="h-64 animate-pulse rounded-lg bg-slate-100" /></Card>

  const rows = data.filter((r) => r.qualifies)
  // his own past is the better comparison when he has one
  const baseline: Baseline = choice ?? (rows.some((r) => r.baseline_type === 'normal') ? 'normal' : 'position')
  const row = rows.find((r) => r.baseline_type === baseline) ?? rows[0]

  if (!row) {
    return (
      <Card title={TITLE}>
        <p className="text-sm text-slate-500">
          Not enough games yet: the breakdown needs 10 regular-season games and 150 minutes at 5-on-5.
        </p>
      </Card>
    )
  }

  const options = (['normal', 'position'] as const).filter((o) => rows.some((r) => r.baseline_type === o))

  return (
    <Card
      title={TITLE}
      subtitle={
        <>
          {breakdownHeadline(row)}
          {scope.gameType === 3 && ' Regular season.'}
        </>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {/* the card matches the toggle: "{id}-position" exists for a player with both */}
          <DownloadCard
            key={row.baseline_type}
            kind="player"
            id={row.baseline_type === 'position' && options.length > 1 ? `${playerId}-position` : playerId}
            scope={scope}
          />
          {options.length > 1 && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-sm" role="group" aria-label="Compare with">
              {options.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={o === row.baseline_type}
                  onClick={() => setChoice(o)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    o === row.baseline_type ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {o === 'normal' ? 'His normal' : 'Position avg'}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    >
      <Waterfall
        start={{ label: baselineLabel(row, scope.season), value: baselineTotal(row), explain: baselineExplain(row) }}
        steps={breakdownBars(row)}
        end={{ label: actualLabel(row), value: actualTotal(row), digits: 0, explain: actualExplain(row) }}
        unit=" pts"
        marker={{
          label: 'Sustainable',
          value: sustainableTotal(row),
          description: GLOSSARY.bdSustainable,
          note: 'Sustainable pace: his points with average luck.',
        }}
      />
      <p className="mt-2 text-xs text-slate-500">
        Points {baselineCaption(row, scope.season)}, at his {row.gp} games. Striped parts are luck, not expected to last. Tap or hover a row’s name for what it means.
        {row.gp < row.gp_all &&
          ` Covers ${row.gp} of his ${row.gp_all} games: the NHL hasn’t published shift data for the rest.`}
      </p>
    </Card>
  )
}
