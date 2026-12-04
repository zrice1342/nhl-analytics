import SkaterLeaderboard from '../components/SkaterLeaderboard'
import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'

export default function LeaderboardPage() {
  const { scope } = useScope()
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Skaters {seasonLabel(scope.season)}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Box score and 5v5 on-ice stats. Click a column to sort; click again to reverse. Hover underlined headers
          for definitions.
        </p>
      </header>
      <SkaterLeaderboard />
    </>
  )
}
