import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerGame } from '../api/types'
import Tooltip from './Tooltip'
import PlayerXgfChart from './PlayerXgfChart'

const toi = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const share = (forValue: number | null, againstValue: number | null) =>
  forValue === null || againstValue === null || forValue + againstValue === 0
    ? '-'
    : ((forValue / (forValue + againstValue)) * 100).toFixed(1)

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
  if (isPending) return <p className="text-gray-500">Loading games…</p>
  if (games.length === 0) {
    return <p className="text-gray-500">{gameType === 3 ? 'No playoff games.' : 'No skater games.'}</p>
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Game log</h2>
           <PlayerXgfChart games={games} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-gray-500">
              <th className="py-2 pr-4">Date</th>
              <th className="py-2 pr-4">Opp</th>
              <th className="py-2 pr-4">Result</th>
              {COLUMNS.map((c) => (
                <th key={c.label} className="py-2 pr-4 text-right">
                  {c.description ? <Tooltip text={c.description}>{c.label}</Tooltip> : c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.game_id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="py-1.5 pr-4 tabular-nums">{g.game_date}</td>
                <td className="py-1.5 pr-4">{g.is_home ? 'vs' : '@'} {g.opponent_abbrev}</td>
                <td className="py-1.5 pr-4">{g.team_result}</td>
                {COLUMNS.map((c) => (
                  <td key={c.label} className="py-1.5 pr-4 text-right tabular-nums">
                    {c.render(g)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

