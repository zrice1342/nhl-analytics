import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, TeamSeason } from '../api/types'
import { GLOSSARY } from '../glossary'
import { ordinal, rankOf } from '../league'
import Breakdown, { type BreakdownItem } from './Breakdown'
import Card from './Card'
import DownloadCard from './DownloadCard'
import { scopeParams } from '../hooks/useScope'

const PARTS: { label: string; description: string; value: (t: TeamSeason) => number }[] = [
  { label: '5v5 play (xG)', description: GLOSSARY.gdXg5v5, value: (t) => t.gd_xg_5v5 },
  { label: 'Special teams (xG)', description: GLOSSARY.gdXgSpecial, value: (t) => t.gd_xg_special },
  { label: '4v4, 3v3, pulled goalie (xG)', description: GLOSSARY.gdXgOther, value: (t) => t.gd_xg_other },
  { label: 'Finishing', description: GLOSSARY.gdFinishing, value: (t) => t.gd_finishing },
  { label: 'Goaltending', description: GLOSSARY.gdGoaltending, value: (t) => t.gd_goaltending },
  { label: 'Empty-net goals', description: GLOSSARY.gdEmptyNet, value: (t) => t.gd_empty_net },
]

export default function TeamGoalBreakdown({ season, scope }: { season: TeamSeason; scope: Scope }) {
  // the same request as the standings page, so it is usually already cached
  const { data: teams } = useQuery({
    queryKey: ['leaderboard', 'teams', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamSeason[]>('/leaderboards/teams', scopeParams(scope), signal),
  })

  const rankNote = (value: (t: TeamSeason) => number) => {
    if (!teams) return null
    const rank = rankOf(teams, season.team_id, value)
    return rank === null ? null : `${ordinal(rank)}`
  }

  const items: BreakdownItem[] = PARTS.map((p) => ({
    label: p.label,
    description: p.description,
    value: p.value(season),
    note: rankNote(p.value),
  }))
  // own goals and the like: only shown when they exist
  if (Math.abs(season.gd_unexplained) >= 0.05) {
    items.push({ label: 'Other goals', description: GLOSSARY.gdUnexplained, value: season.gd_unexplained })
  }

  return (
    <Card
      title="Where the goal differential came from"
      subtitle={`Expected goals show how well they played; finishing and goaltending show how much shooting and saves added. Rank of ${teams?.length ?? 32} in grey.`}
      actions={<DownloadCard kind="team" id={season.team_id} scope={scope} />}
    >
      <Breakdown
        items={items}
        total={{ label: 'Goal differential', value: season.goal_diff, digits: 0, note: rankNote((t) => t.goal_diff) }}
      />
    </Card>
  )
}
