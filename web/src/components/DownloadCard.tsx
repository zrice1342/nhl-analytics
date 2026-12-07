import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'

// Share cards are drawn nightly for the newest regular season and served from the public
// cards bucket (cards/build.py). VITE_CARDS_URL is that bucket's public address, e.g.
// https://cards.hockeygdb.com: not a secret. Unset (local dev), the buttons don't show.
const CARDS_URL = import.meta.env.VITE_CARDS_URL as string | undefined

/**
 * "Download image": the 1080x1350 share card for this player, goalie, team or change. Shown only
 * where a card exists: the newest regular season, and (via available) an entity that
 * qualifies for one.
 */
export default function DownloadCard({
  kind,
  id,
  scope,
  available = true,
}: {
  kind: 'player' | 'goalie' | 'team' | 'event'
  id: number | string
  /** the page's season: cards exist for the newest regular season only (not needed for events) */
  scope?: Scope
  available?: boolean
}) {
  const seasons = useSeasons()
  const current = !scope || (scope.gameType === 2 && scope.season === seasons[0]?.season)
  if (!CARDS_URL || !available || !current) return null
  return (
    <a
      href={`${CARDS_URL}/portrait/${kind}/${id}.png`}
      download
      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 hover:text-slate-900"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
        <path d="M10 3a1 1 0 0 1 1 1v7.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L9 11.6V4a1 1 0 0 1 1-1ZM4 15a1 1 0 0 1 1 1h10a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1Z" />
      </svg>
      Download image
    </a>
  )
}
