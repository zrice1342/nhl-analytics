import type { TeamSeason } from './api/types'

/**
 * League-wide special-teams rates, from summed totals across all teams (total xG / total
 * minutes), not an average of 32 teams' rates: a team with more power-play time should
 * weigh more. Every power play is someone's penalty kill, so the PP and PK sides use the
 * same league pool.
 */
export function leagueSpecialTeams(teams: TeamSeason[]) {
  const sum = (pick: (t: TeamSeason) => number) => teams.reduce((acc, t) => acc + pick(t), 0)
  const ppToi = sum((t) => t.pp_toi_seconds)
  const pkToi = sum((t) => t.pk_toi_seconds)
  return {
    ppPct: sum((t) => t.pp_goals) / sum((t) => t.pp_opportunities),
    pkPct: 1 - sum((t) => t.pp_goals_against) / sum((t) => t.times_shorthanded),
    ppXgfPer60: (3600 * sum((t) => t.pp_xgf)) / ppToi,
    pkXgaPer60: (3600 * sum((t) => t.pk_xga)) / pkToi,
    powerPlaysPerTeam: sum((t) => t.pp_opportunities) / teams.length,
  }
}

export type LeagueSpecialTeams = ReturnType<typeof leagueSpecialTeams>

/** 1-based rank of a team's value among all teams ("1st" = best) */
export function rankOf(teams: TeamSeason[], teamId: number, value: (t: TeamSeason) => number | null, lowerIsBetter = false) {
  const mine = value(teams.find((t) => t.team_id === teamId)!)
  if (mine === null) return null
  const better = teams.filter((t) => {
    const v = value(t)
    return v !== null && (lowerIsBetter ? v < mine : v > mine)
  }).length
  return better + 1
}

export const ordinal = (n: number) => {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}
