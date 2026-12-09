// The scoring breakdown's bars and headline, from one GET /players/{id}/breakdown row.
// Pure functions: the player page and anything else that describes a breakdown share them.
import type { ScoringBreakdown } from './api/types'
import { GLOSSARY } from './glossary'
import { toi } from './format'

export interface BreakdownBar {
  key: 'toi' | 'chances' | 'finish_own' | 'finish_tm' | 'finishing' | 'ipp' | 'en'
  label: string
  /** the plain-English line always shown under the label */
  explain: string
  /** how the bar reads in the headline: "mostly from {because}" */
  because: string
  value: number
  description: string
  /** the part of value that is luck: drawn striped */
  luck?: number
  detail?: string
}

const goals = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`

const noun = (b: ScoringBreakdown) => (b.position_group === 'F' ? 'forward' : 'defenceman')

/** "than usual" / "than an average forward at his minutes" */
function than(b: ScoringBreakdown): string {
  return b.baseline_type === 'normal' ? 'than usual' : `than an average ${noun(b)} at his minutes`
}

/** "1.2 more points than usual" / "1.2 fewer points than an average forward": every step's line leads with what it is relative to */
function lead(b: ScoringBreakdown, v: number): string {
  const n = fmt(v)
  return `${n} ${v >= 0 ? 'more' : 'fewer'} ${n === '1' ? 'point' : 'points'} ${than(b)}`
}

export function breakdownBars(b: ScoringBreakdown): BreakdownBar[] {
  // the words follow each bar's sign: "more" chances when it adds points, "fewer" when it costs them
  const up = (v: number) => v >= 0
  const own = b.contrib_finish_own ?? 0
  const tm = b.contrib_finish_tm ?? 0
  const finishing: BreakdownBar[] = b.finish_split
    ? [
        {
          key: 'finish_own',
          label: 'Finishing: his shots',
          explain: `${lead(b, own)}, from his own shots going in ${up(own) ? 'more' : 'less'} often than expected.`,
          because: 'his own shooting',
          value: own,
          description: GLOSSARY.bdFinishOwn,
          luck: b.luck_finish_own,
        },
        {
          key: 'finish_tm',
          label: 'Finishing: teammates',
          explain: `${lead(b, tm)}, from linemates’ shots going in ${up(tm) ? 'more' : 'less'} often than expected while he’s on the ice.`,
          because: 'his linemates’ shooting',
          value: tm,
          description: GLOSSARY.bdFinishTm,
          // teammates' finishing is all luck as far as he is concerned
          luck: tm,
        },
      ]
    : [
        {
          key: 'finishing',
          label: 'Finishing',
          explain: `${lead(b, b.contrib_finishing)}, from shots going in ${up(b.contrib_finishing) ? 'more' : 'less'} often than expected while he’s on the ice, his and his linemates’.`,
          because: `shots going in ${up(b.contrib_finishing) ? 'more' : 'less'} often with him on the ice`,
          value: b.contrib_finishing,
          description: GLOSSARY.bdFinishNet,
          luck: b.luck_finish_own,
          detail: `Goals vs the baseline rate: his shots ${goals(b.finish_own_goals)}, teammates’ ${goals(b.finish_tm_goals)}.`,
        },
      ]
  const more = (v: number) => (up(v) ? 'more' : 'less')
  const many = (v: number) => (up(v) ? 'more' : 'fewer')
  const bars: BreakdownBar[] = [
    {
      key: 'toi',
      label: 'Ice time',
      explain: `${lead(b, b.contrib_toi)}, from playing ${many(b.contrib_toi)} minutes. Power-play minutes count the most.`,
      because: `playing ${more(b.contrib_toi)}`,
      value: b.contrib_toi,
      description: GLOSSARY.bdToi,
    },
    {
      key: 'chances',
      label: 'Chance creation',
      explain: `${lead(b, b.contrib_chances)}, from his team getting ${many(b.contrib_chances)} chances while he’s on the ice.`,
      because: `his team getting ${many(b.contrib_chances)} chances with him on the ice`,
      value: b.contrib_chances,
      description: GLOSSARY.bdChances,
    },
    ...finishing,
    {
      key: 'ipp',
      label: 'Involvement (IPP)',
      explain: `${lead(b, b.contrib_ipp)}, from being in on ${many(b.contrib_ipp)} of the goals scored while he’s on the ice.`,
      because: `being in on ${many(b.contrib_ipp)} of the goals scored while he’s on the ice`,
      value: b.contrib_ipp,
      description: GLOSSARY.bdIpp,
      luck: b.luck_ipp,
    },
    {
      key: 'en',
      label: 'Empty-net points',
      explain: `${lead(b, b.contrib_en)}, on empty-net goals.`,
      because: 'empty-net points',
      value: b.contrib_en,
      description: GLOSSARY.bdEmptyNet,
    },
  ]
  // against the position average the baseline plays his minutes: no ice-time bar (it is 0)
  return b.baseline_type === 'position' ? bars.filter((bar) => bar.key !== 'toi') : bars
}

/** totals including empty-net points: what the waterfall starts and ends on */
export const baselineTotal = (b: ScoringBreakdown) => b.baseline_points + b.baseline_en_points
export const actualTotal = (b: ScoringBreakdown) => b.actual_points + b.en_points
export const sustainableTotal = (b: ScoringBreakdown) => b.sustainable_points + b.en_points

/** the line under the baseline row */
export function baselineExplain(b: ScoringBreakdown): string {
  if (b.baseline_type === 'normal') return `What he’d have at his usual scoring rate over these ${b.gp} games.`
  return `What a typical ${noun(b)} would score in his ${toi(b.toi_per_gp_now * 60)} a game over ${b.gp} games.`
}

/** the line under the actual-points row */
export const actualExplain = (b: ScoringBreakdown) => `His points in these ${b.gp} games.`

/** "His 2024–26 pace" / "Average forward at his minutes" */
export function baselineLabel(b: ScoringBreakdown, season: number): string {
  if (b.baseline_type === 'position') return `Average ${noun(b)} at his minutes`
  return `His ${priorSpan(season)} pace`
}

/** "vs his 2024–26 normal" / "vs an average forward at his minutes" (for footers and image captions) */
export function baselineCaption(b: ScoringBreakdown, season: number): string {
  if (b.baseline_type === 'position') return `vs an average ${noun(b)} at his minutes`
  return `vs his ${priorSpan(season)} normal`
}

/** the two seasons before, e.g. 20262027 -> "2024–26" */
export function priorSpan(season: number): string {
  const start = Math.floor(season / 10000)
  return `${start - 2}–${String(start).slice(2)}`
}

const fmt = (n: number) => Math.abs(n).toFixed(1).replace(/\.0$/, '')

/**
 * "10.1 points above his usual pace, mostly from being in on more of the goals scored while
 * he’s on the ice."
 * The largest bar pushing the same way as the total is named in words, never by its label.
 */
export function breakdownHeadline(b: ScoringBreakdown): string {
  const delta = actualTotal(b) - baselineTotal(b)
  const pace = b.baseline_type === 'normal' ? 'his usual pace' : `an average ${noun(b)} at his minutes`
  if (Math.abs(delta) < 0.5) return `${coverage(b)}Right on ${pace}.`
  const direction = delta > 0 ? 'above' : 'below'
  const sameWay = breakdownBars(b).filter((bar) => Math.sign(bar.value) === Math.sign(delta))
  const top = sameWay.sort((a, c) => Math.abs(c.value) - Math.abs(a.value))[0]
  const head = `${coverage(b)}${fmt(delta)} points ${direction} ${pace}`
  return top ? `${head}, mostly from ${top.because}.` : `${head}.`
}

/** "In 23 of 32 games: " when games without NHL shift data are left out, else "" */
export function coverage(b: ScoringBreakdown): string {
  return b.gp < b.gp_all ? `In ${b.gp} of ${b.gp_all} games: ` : ''
}

/** "Actual points", or "Actual points (23 GP)" when the breakdown covers only some games */
export function actualLabel(b: ScoringBreakdown): string {
  return b.gp < b.gp_all ? `Actual points (${b.gp} GP)` : 'Actual points'
}
