import TeamStandings from '../components/TeamStandings'
import TeamStyleChart from '../components/TeamStyleChart'
import { SEASON_LABEL } from '../format'

export default function TeamsPage() {
  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Teams {SEASON_LABEL}</h1>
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
