import { useScope } from '../hooks/useScope'
import { seasonLabel } from '../seasons'
import GameTypeToggle from './GameTypeToggle'

/** season picker + regular season / playoffs toggle; onChange lets a page reset paging etc. */
export default function ScopeControls({ onChange }: { onChange?: () => void }) {
  const { scope, setScope, seasons } = useScope()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Season"
        value={scope.season}
        onChange={(e) => {
          setScope({ season: Number(e.target.value) })
          onChange?.()
        }}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-medium text-slate-900 focus:outline-2 focus:outline-sky-500"
      >
        {seasons.map((s) => (
          <option key={s.season} value={s.season}>
            {seasonLabel(s.season)}
          </option>
        ))}
      </select>
      <GameTypeToggle
        value={scope.gameType}
        onChange={(t) => {
          setScope({ gameType: t })
          onChange?.()
        }}
      />
    </div>
  )
}
