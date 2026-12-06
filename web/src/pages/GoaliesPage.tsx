import GoalieLeaderboard from '../components/GoalieLeaderboard'
import GoalieWorkloadChart from '../components/GoalieWorkloadChart'
import { GoalieHighlights } from '../components/Highlights'
import PageHero from '../components/PageHero'
import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'

export default function GoaliesPage() {
  const { scope } = useScope()
  return (
    <>
      <PageHero
        eyebrow={`${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`}
        title="Goalies"
        subtitle="GSAx (goals saved above expected): goals allowed vs. what an average goalie allows on the same shots."
      >
        <GoalieHighlights />
      </PageHero>
      <div className="space-y-6">
        <GoalieLeaderboard />
        <GoalieWorkloadChart />
      </div>
    </>
  )
}
