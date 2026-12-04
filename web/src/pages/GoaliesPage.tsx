import GoalieLeaderboard from '../components/GoalieLeaderboard'
import { SEASON_LABEL } from '../format'

export default function GoaliesPage() {
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Goalies {SEASON_LABEL}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Save % depends on the shots a goalie faces. GSAx (goals saved above expected) adjusts for shot quality:
          it compares his goals allowed with what an average goalie would allow on the same shots.
        </p>
      </header>
      <GoalieLeaderboard />
    </>
  )
}
