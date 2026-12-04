import TeamStandings from '../components/TeamStandings'
import TeamStyleChart from '../components/TeamStyleChart'
import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'

export default function TeamsPage() {
  const { scope } = useScope()
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Teams {seasonLabel(scope.season)}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Standings, special teams and 5v5 play. Click a team for its page.
        </p>
      </header>
      <div className="space-y-6">
        <TeamStandings />
        <TeamStyleChart />
      </div>
    </>
  )
}
