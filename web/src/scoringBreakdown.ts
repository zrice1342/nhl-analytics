// The scoring breakdown's bars and headline, from one GET /players/{id}/breakdown row.
// Pure functions: the player page and anything else that describes a breakdown share them.
import type { ScoringBreakdown } from './api/types'
import { GLOSSARY } from './glossary'

export interface BreakdownBar {
  key: 'toi' | 'chances' | 'finish_own' | 'finish_tm' | 'finishing' | 'ipp' | 'en'
  label: string
  /** how the bar reads in a sentence: "{n} of them from {phrase}" */
  phrase: string
  value: number
  description: string
  /** mostly luck: drawn striped */
  hatched?: boolean
  detail?: string
}

const goals = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`

export function breakdownBars(b: ScoringBreakdown): BreakdownBar[] {
  const finishing: BreakdownBar[] = b.finish_split
    ? [
        { key: 'finish_own', label: 'Finishing: his shots', phrase: 'his own finishing', value: b.contrib_finish_own ?? 0, description: GLOSSARY.bdFinishOwn },
        { key: 'finish_tm', label: 'Finishing: teammates', phrase: 'teammates’ finishing', value: b.contrib_finish_tm ?? 0, description: GLOSSARY.bdFinishTm, hatched: true },
      ]
    : [
        {
          key: 'finishing',
          label: 'Finishing',
          phrase: 'finishing',
          value: b.contrib_finishing,
          description: GLOSSARY.bdFinishNet,
          detail: `Goals vs the baseline rate: his shots ${goals(b.finish_own_goals)}, teammates’ ${goals(b.finish_tm_goals)}.`,
        },
      ]
  return [
    { key: 'toi', label: 'Ice time', phrase: 'ice time', value: b.contrib_toi, description: GLOSSARY.bdToi },
    { key: 'chances', label: 'Chance creation', phrase: 'chance creation', value: b.contrib_chances, description: GLOSSARY.bdChances },
    ...finishing,
    { key: 'ipp', label: 'Involvement (IPP)', phrase: 'involvement', value: b.contrib_ipp, description: GLOSSARY.bdIpp },
    { key: 'en', label: 'Empty-net points', phrase: 'empty-net points', value: b.contrib_en, description: GLOSSARY.bdEmptyNet },
  ]
}

/** totals including empty-net points: what the waterfall starts and ends on */
export const baselineTotal = (b: ScoringBreakdown) => b.baseline_points + b.baseline_en_points
export const actualTotal = (b: ScoringBreakdown) => b.actual_points + b.en_points
export const sustainableTotal = (b: ScoringBreakdown) => b.sustainable_points + b.en_points

/** "His 2024–26 pace" / "Average forward" */
export function baselineLabel(b: ScoringBreakdown, season: number): string {
  if (b.baseline_type === 'position') return b.position_group === 'F' ? 'Average forward' : 'Average defenceman'
  return `His ${priorSpan(season)} pace`
}

/** "vs his 2024–26 normal" / "vs an average forward" (for footers and image captions) */
export function baselineCaption(b: ScoringBreakdown, season: number): string {
  if (b.baseline_type === 'position') return b.position_group === 'F' ? 'vs an average forward' : 'vs an average defenceman'
  return `vs his ${priorSpan(season)} normal`
}

/** the two seasons before, e.g. 20262027 -> "2024–26" */
export function priorSpan(season: number): string {
  const start = Math.floor(season / 10000)
  return `${start - 2}–${String(start).slice(2)}`
}

const fmt = (n: number) => Math.abs(n).toFixed(1).replace(/\.0$/, '')

/**
 * "6.5 points above his usual pace, 4 of them from teammates’ finishing."
 * The largest bar pushing the same way as the total is named.
 */
export function breakdownHeadline(b: ScoringBreakdown): string {
  const delta = actualTotal(b) - baselineTotal(b)
  const pace =
    b.baseline_type === 'normal' ? 'his usual pace' : b.position_group === 'F' ? 'an average forward’s pace' : 'an average defenceman’s pace'
  if (Math.abs(delta) < 0.5) return `Right on ${pace}.`
  const direction = delta > 0 ? 'above' : 'below'
  const sameWay = breakdownBars(b).filter((bar) => Math.sign(bar.value) === Math.sign(delta))
  const top = sameWay.sort((a, c) => Math.abs(c.value) - Math.abs(a.value))[0]
  const head = `${fmt(delta)} points ${direction} ${pace}`
  return top ? `${head}, ${fmt(top.value)} of them from ${top.phrase}.` : `${head}.`
}
