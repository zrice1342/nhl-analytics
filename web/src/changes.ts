// How each kind of What Changed card is labelled and its numbers written. The card's
// sentence comes from the API (feed/detect.py); this file adds the tag, the big
// before -> after figures and the filter groups.
import type { ChangeEvent, ChangeType } from './api/types'
import { toi } from './format'

/** good / bad for the player or team, or neither (a new line, an absence) */
export type Tone = 'good' | 'bad' | 'neutral'

const TAGS: Record<string, { label: string; tone: Tone }> = {
  'role:up': { label: 'More ice time', tone: 'good' },
  'role:down': { label: 'Less ice time', tone: 'bad' },
  'role:pp_up': { label: 'Bigger PP role', tone: 'good' },
  'role:pp_down': { label: 'Smaller PP role', tone: 'bad' },
  'lines:new': { label: 'New line', tone: 'neutral' },
  'play:better': { label: 'Playing better', tone: 'good' },
  'play:worse': { label: 'Playing worse', tone: 'bad' },
  'finishing:hot': { label: 'Hot finishing', tone: 'good' },
  'finishing:cold': { label: 'Cold finishing', tone: 'bad' },
  'streak:hot': { label: 'Point streak', tone: 'good' },
  'streak:cold': { label: 'Scoring drought', tone: 'bad' },
  'goalie:gsax_up': { label: 'Goalies hot', tone: 'good' },
  'goalie:gsax_down': { label: 'Goalies cold', tone: 'bad' },
  'goalie:share_down': { label: 'Starter change', tone: 'neutral' },
  'goalie:share_up': { label: 'Starter back', tone: 'neutral' },
  'absence:out': { label: 'Out of lineup', tone: 'neutral' },
}

export const changeTag = (e: Pick<ChangeEvent, 'change_type' | 'direction'>) =>
  TAGS[`${e.change_type}:${e.direction}`] ?? { label: e.change_type, tone: 'neutral' as Tone }

/** the filter chips on the This Week page */
export const CHANGE_FILTERS: { id: ChangeType | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'role', label: 'Ice time' },
  { id: 'lines', label: 'Lines' },
  { id: 'play', label: '5v5 play' },
  { id: 'finishing', label: 'Finishing' },
  { id: 'streak', label: 'Streaks' },
  { id: 'goalie', label: 'Goalies' },
  { id: 'absence', label: 'Absences' },
]

/** what before/after measure, in words */
export const METRIC_LABELS: Record<string, string> = {
  toi5: '5v5 ice time a game',
  pp_share: 'share of his team’s PP time',
  xgf_pct: '5v5 expected-goal share',
  xgf60: '5v5 expected goals for / 60',
  xga60: '5v5 expected goals against / 60',
  finishing: 'goals minus expected goals',
  points: 'straight games with a point',
  gsax10: 'goals saved above expected',
  starter_share: 'share of starts',
  games_missed: 'straight games missed',
  lines: 'top line',
}

/** one value of a metric, as the card prints it */
export function metricValue(metric: string, v: number | null): string {
  if (v === null) return '–'
  switch (metric) {
    case 'toi5':
      return toi(v)
    case 'pp_share':
    case 'xgf_pct':
    case 'starter_share':
      return `${(v * 100).toFixed(0)}%`
    case 'xgf60':
    case 'xga60':
      return v.toFixed(2)
    case 'finishing':
    case 'gsax10':
      return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
    default:
      return String(Math.round(v))
  }
}

/**
 * The card's big figures: [before, after] for a swing between two values, or a single
 * figure when only one number means anything (a streak's length, goals above expected).
 */
export function bigFigures(e: ChangeEvent): { before?: string; after: string; unit: string } | null {
  switch (e.metric) {
    case 'toi5':
    case 'pp_share':
    case 'xgf_pct':
    case 'xgf60':
    case 'xga60':
    case 'starter_share':
      return { before: metricValue(e.metric, e.before), after: metricValue(e.metric, e.after), unit: METRIC_LABELS[e.metric] }
    case 'finishing':
      // after = goals, before = expected goals, over the last 10
      if (e.after === null || e.before === null) return null
      return { after: `${e.after.toFixed(0)} G`, unit: `on ${e.before.toFixed(1)} expected, last 10 games` }
    case 'gsax10':
      return { after: metricValue('gsax10', e.after), unit: 'goals saved above expected, last 10' }
    case 'points':
    case 'games_missed':
      return { after: metricValue(e.metric, e.after), unit: METRIC_LABELS[e.metric] }
    default:
      return null
  }
}

/** "Dec 3" from an ISO date, read as a calendar day (no time-zone shift) */
export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** changes measured against past 10-game swings; lines, streaks and absences are plain events */
export const isRated = (e: Pick<ChangeEvent, 'change_type'>) =>
  ['role', 'play', 'finishing', 'goalie'].includes(e.change_type)

/** "Rarer than 97% of 10-game swings": capped at 99, a top-of-scale swing reads 99 */
export const rarityText = (e: Pick<ChangeEvent, 'change_type' | 'rarity_pct'>) =>
  e.rarity_pct === null || !isRated(e) ? null : `Rarer than ${Math.min(Math.floor(e.rarity_pct), 99)}% of 10-game swings`

export const TONE_CLASSES: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  bad: 'bg-rose-50 text-rose-800 ring-rose-200',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
}

export const TONE_ARROW: Record<Tone, string> = { good: '▲', bad: '▼', neutral: '●' }

/** a line's players as a lookup key, whatever order they're listed in */
export const unitPlayersKey = (ids: number[]) => [...ids].sort((a, b) => a - b).join('-')
