import GoalieLeaderboard from '../components/GoalieLeaderboard'
import GoalieWorkloadChart from '../components/GoalieWorkloadChart'
import { SEASON_LABEL } from '../format'

export default function GoaliesPage() {
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Goalies {SEASON_LABEL}</h1>
        <p className="mt-1 text-sm text-slate-500">
          GSAx (goals saved above expected) compares a goalie’s goals allowed with what an average goalie
          would allow on the same shots.
        </p>
      </header>
      <div className="space-y-6">
        <GoalieLeaderboard />
        <GoalieWorkloadChart />
      </div>
    </>
  )
}
