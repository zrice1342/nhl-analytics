import PageHero from '../components/PageHero'
import { SkaterHighlights } from '../components/Highlights'
import SkaterLeaderboard from '../components/SkaterLeaderboard'
import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'

export default function LeaderboardPage() {
  const { scope } = useScope()
  return (
    <>
      <PageHero
        eyebrow={`${seasonLabel(scope.season)} ${scope.gameType === 3 ? 'playoffs' : 'regular season'}`}
        title="Skaters"
        subtitle="Box score and 5v5 on-ice stats. Click a column to sort; click again to reverse. Hover underlined headers for definitions."
      >
        <SkaterHighlights />
      </PageHero>
      <SkaterLeaderboard />
    </>
  )
}
