import { TeamHighlights } from '../components/Highlights'
import PageHero from '../components/PageHero'
import TeamStandings from '../components/TeamStandings'
import TeamStyleChart from '../components/TeamStyleChart'
import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'

export default function TeamsPage() {
  const { scope } = useScope()
  return (
    <>
      <PageHero
        eyebrow={`${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`}
        title="Teams"
        subtitle="Standings, special teams and 5v5 play. Click a team for its page."
      >
        <TeamHighlights />
      </PageHero>
      <div className="space-y-6">
        <TeamStandings />
        <TeamStyleChart />
      </div>
    </>
  )
}
