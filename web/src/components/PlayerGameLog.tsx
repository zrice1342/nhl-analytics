import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerGame } from '../api/types'
import { share, toi } from '../format'
import Card from './Card'
import Tooltip from './Tooltip'

interface Column {
  label: string
  description?: string
  render: (g: PlayerGame) => string | number
}

const COLUMNS: Column[] = [
  { label: 'G', render: (g) => g.goals },
  { label: 'A', render: (g) => g.assists },
  { label: 'P', render: (g) => g.points },
  { label: 'SOG', description: 'Shots on goal: shots that reached the goalie or went in.', render: (g) => g.shots_on_goal },
  { label: 'TOI', description: 'Total time on ice in this game, all situations (minutes:seconds).', render: (g) => toi(g.toi_seconds) },
  {
    label: 'CF%',
    description:
      "His team's share of 5v5 shot attempts (on goal, missed, blocked) while he was on the ice this game. 50% is even. Very noisy for a single game.",
    render: (g) => share(g.cf_5v5, g.ca_5v5),
  },
  {
    label: 'xGF%',
    description:
      "His team's share of 5v5 expected goals while he was on the ice this game. Weights each shot by its quality. Very noisy for a single game; the trend matters more.",
    render: (g) => share(g.xgf_5v5, g.xga_5v5),
  },
]

export default function PlayerGameLog({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  const { data: games, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'games', gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerGame[]>(`/players/${playerId}/games`, { game_type: gameType }, signal),
  })

  if (error) return <p className="text-red-600">Failed to load games: {error.message}</p>
  if (isPending) return <Card title="Game log"><p className="text-sm text-slate-500">Loading games…</p></Card>
  if (games.length === 0) return null

  return (
    <Card title="Game log" subtitle={`${games.length} games · on-ice stats are 5v5; – means no NHL shift data`} flush>
      <div className="max-h-[32rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2.5 pl-5 pr-4 font-medium">Date</th>
              <th className="py-2.5 pr-4 font-medium">Opp</th>
              <th className="py-2.5 pr-4 font-medium">Result</th>
              {COLUMNS.map((c) => (
                <th key={c.label} className="py-2.5 pr-5 text-right font-medium">
                  {c.description ? <Tooltip text={c.description}>{c.label}</Tooltip> : c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.game_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className="whitespace-nowrap py-2 pl-5 pr-4 tabular-nums text-slate-500">{g.game_date}</td>
                <td className="whitespace-nowrap py-2 pr-4">
                  <span className="text-slate-400">{g.is_home ? 'vs' : '@'}</span> {g.opponent_abbrev}
                </td>
                <td className={`py-2 pr-4 ${g.team_result === 'W' ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                  {g.team_result}
                </td>
                {COLUMNS.map((c) => (
                  <td key={c.label} className="py-2 pr-5 text-right tabular-nums text-slate-700">
                    {c.render(g)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
