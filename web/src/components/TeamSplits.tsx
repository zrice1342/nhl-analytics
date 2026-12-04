import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, TeamGame } from '../api/types'
import { dec, pct, share } from '../format'
import { GLOSSARY } from '../glossary'
import Card from './Card'
import Tooltip from './Tooltip'
import { scopeParams } from '../hooks/useScope'

const DAY_MS = 24 * 60 * 60 * 1000
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS

interface Split {
  label: string
  description?: string
  games: TeamGame[]
}

/** days since the previous game; null for the first game */
function restDays(games: TeamGame[]) {
  const sorted = [...games].sort((a, b) => a.game_date.localeCompare(b.game_date))
  return new Map(sorted.map((g, i) => [g.game_id, i === 0 ? null : dayNumber(g.game_date) - dayNumber(sorted[i - 1].game_date)]))
}

/**
 * The game log shows the official final score, which gives the shootout winner one
 * extra goal. Goals for/against leave it out, as NHL.com and the standings do.
 */
const shootoutGoal = (g: TeamGame, won: boolean) => (g.last_period_type === 'SO' && (g.result === 'W') === won ? 1 : 0)

function summarize(games: TeamGame[]) {
  const sum = (pick: (g: TeamGame) => number) => games.reduce((acc, g) => acc + pick(g), 0)
  const wins = games.filter((g) => g.result === 'W').length
  const otl = games.filter((g) => g.result === 'OTL').length
  return {
    gp: games.length,
    record: `${wins}-${games.length - wins - otl}-${otl}`,
    pointPct: games.length ? (2 * wins + otl) / (2 * games.length) : null,
    gfPerGame: games.length ? sum((g) => g.goals_for - shootoutGoal(g, true)) / games.length : null,
    gaPerGame: games.length ? sum((g) => g.goals_against - shootoutGoal(g, false)) / games.length : null,
    xgf: share(sum((g) => g.xgf_5v5), sum((g) => g.xga_5v5)),
    pp: sum((g) => g.pp_opportunities) ? sum((g) => g.pp_goals) / sum((g) => g.pp_opportunities) : null,
  }
}

export default function TeamSplits({ teamId, scope }: { teamId: number; scope: Scope }) {
  // same queryKey as the game log and xGF chart: one shared request
  const { data: games, error, isPending } = useQuery({
    queryKey: ['team', teamId, 'games', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamGame[]>(`/teams/${teamId}/games`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load games: {error.message}</p>
  if (isPending) return <Card title="Splits"><p className="text-sm text-slate-500">Loading…</p></Card>
  if (games.length === 0) return null

  const rest = restDays(games)
  const splits: Split[] = [
    { label: 'All games', games },
    { label: 'Home', games: games.filter((g) => g.is_home) },
    { label: 'Away', games: games.filter((g) => !g.is_home) },
    {
      label: 'Back-to-back',
      description: 'Second game on consecutive days.',
      games: games.filter((g) => rest.get(g.game_id) === 1),
    },
    {
      label: '1 day of rest',
      games: games.filter((g) => rest.get(g.game_id) === 2),
    },
    {
      label: '2+ days of rest',
      games: games.filter((g) => (rest.get(g.game_id) ?? 0) >= 3),
    },
  ].filter((s) => s.games.length > 0)

  const th = 'py-2.5 pr-5 text-right font-medium'
  return (
    <Card flush title="Splits" subtitle="Home vs away and by rest. xGF% is 5-on-5.">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2.5 pl-5 pr-4 text-left font-medium" />
              <th className={th}>GP</th>
              <th className={th}><Tooltip text={GLOSSARY.record}>Record</Tooltip></th>
              <th className={th}><Tooltip text={GLOSSARY.pointPct}>P%</Tooltip></th>
              <th className={th}>GF/GP</th>
              <th className={th}>GA/GP</th>
              <th className={th}><Tooltip text={GLOSSARY.teamXgf}>xGF%</Tooltip></th>
              <th className={th}><Tooltip text={GLOSSARY.ppPct}>PP%</Tooltip></th>
            </tr>
          </thead>
          <tbody>
            {splits.map((s) => {
              const r = summarize(s.games)
              return (
                <tr key={s.label} className="border-b border-slate-100 last:border-0">
                  <td className="whitespace-nowrap py-2 pl-5 pr-4 font-medium text-slate-900">
                    {s.description ? <Tooltip text={s.description}>{s.label}</Tooltip> : s.label}
                  </td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{r.gp}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{r.record}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{dec(r.pointPct, 3)}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{dec(r.gfPerGame)}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{dec(r.gaPerGame)}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{r.xgf}</td>
                  <td className="py-2 pr-5 text-right tabular-nums text-slate-700">{pct(r.pp)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
