import SkaterLeaderboard from '../components/SkaterLeaderboard'
import { SEASON_LABEL } from '../format'

export default function LeaderboardPage() {
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Skaters {SEASON_LABEL}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Box score and 5v5 on-ice stats. Click a column to sort; click again to reverse. Hover underlined headers
          for definitions.
        </p>
      </header>
      <SkaterLeaderboard />
    </>
  )
}
