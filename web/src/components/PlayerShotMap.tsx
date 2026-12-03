import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { GameType, PlayerShot, ShotZone } from '../api/types' 
import { useId } from 'react'
import Card from './Card'

const toScreenX = (y: number) => -y
const toScreenY = (x: number) => 100 - x


// half-rink outline: side boards, 28 ft corner radius, end boards
const BOARDS = 'M -42.5 75 L -42.5 28 A 28 28 0 0 1 -14.5 0 L 14.5 0 A 28 28 0 0 1 42.5 28 L 42.5 75 Z'

type DrawnZone = Exclude<ShotZone, 'outside_oz'>

// screen-space rectangles (feet), matching the dbt shot_zone boundaries
const ZONES: Record<DrawnZone, { label: string; x: number; y: number; w: number; h: number }> = {
  behind_net:   { label: 'Behind net',   x: -42.5, y: 0,  w: 85,   h: 11 },
  low_slot:     { label: 'Low slot',     x: -9,    y: 11, w: 18,   h: 20 },
  high_slot:    { label: 'High slot',    x: -9,    y: 31, w: 18,   h: 15 },
  left_circle:  { label: 'Left circle',  x: -42.5, y: 11, w: 33.5, h: 35 },
  right_circle: { label: 'Right circle', x: 9,     y: 11, w: 33.5, h: 35 },
  left_point:   { label: 'Left point',   x: -42.5, y: 46, w: 33.5, h: 29 },
  center_point: { label: 'Center point', x: -9,    y: 46, w: 18,   h: 29 },
  right_point:  { label: 'Right point',  x: 9,     y: 46, w: 33.5, h: 29 },
}

interface ZoneStats { shots: number; goals: number; xg: number }

function summarizeZones(shots: PlayerShot[]) {
  const stats = {} as Record<ShotZone, ZoneStats>
  for (const s of shots) {
    const z = (stats[s.shot_zone] ??= { shots: 0, goals: 0, xg: 0 })
    z.shots += 1
    z.goals += Number(s.is_goal)
    z.xg += s.xg
  }
  return stats
}


function Rink() {
  return (
    <g fill="none" stroke="#9ca3af" strokeWidth={0.4}>
      <path d={BOARDS} stroke="#6b7280" strokeWidth={0.6} />
      <line x1={-36.75} y1={11} x2={36.75} y2={11} stroke="#f87171" />                    {/* goal line */}
      <line x1={-42.5} y1={74.5} x2={42.5} y2={74.5} stroke="#60a5fa" strokeWidth={1} /> {/* blue line */}
      <circle cx={-22} cy={31} r={15} stroke="#f87171" />                                {/* faceoff circles */}
      <circle cx={22} cy={31} r={15} stroke="#f87171" />
      <circle cx={-22} cy={31} r={0.8} fill="#f87171" stroke="none" />                   {/* dots */}
      <circle cx={22} cy={31} r={0.8} fill="#f87171" stroke="none" />
      <path d="M -6 11 A 6 6 0 0 0 6 11" fill="#dbeafe" stroke="#f87171" />              {/* crease */}
      <rect x={-3} y={7.67} width={6} height={3.33} stroke="#6b7280" />                  {/* net */}
    </g>
  )
}

export default function PlayerShotMap({ playerId, gameType }: { playerId: number; gameType: GameType }) {
  const clipId = useId()
  const { data: shots, error, isPending } = useQuery({
    queryKey: ['player', playerId, 'shots', gameType],
    queryFn: ({ signal }) =>
      getJson<PlayerShot[]>(`/players/${playerId}/shots`, { game_type: gameType }, signal),
  })

  if (error) return <p className="text-red-600">Failed to load shots: {error.message}</p>
  if (isPending) return <Card title="Shot map"><p className="text-sm text-slate-500">Loading shots…</p></Card>
  if (shots.length === 0) return null

  const stats = summarizeZones(shots)
  const totalXg = shots.reduce((sum, s) => sum + s.xg, 0)
  const maxXg = Math.max(...Object.values(stats).map((z) => z.xg))
  const outside = stats.outside_oz?.shots ?? 0
  // draw goals last so they sit on top of misses
  const drawn = shots.filter((s) => s.shot_zone !== 'outside_oz').sort((a, b) => Number(a.is_goal) - Number(b.is_goal))

  return (
    <Card title="Shot map" subtitle={`${shots.length} unblocked shots, all situations`}>
      <svg viewBox="-42.5 0 85 75" className="w-full" role="img" aria-label="Shot map">
        <defs>
          <clipPath id={clipId}>
            <path d={BOARDS} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {(Object.keys(ZONES) as DrawnZone[]).map((key) => {
            const zone = ZONES[key]
            const z = stats[key] ?? { shots: 0, goals: 0, xg: 0 }
            const share = totalXg === 0 ? 0 : z.xg / totalXg
            return (
              <g key={key}>
                <rect
                  x={zone.x} y={zone.y} width={zone.w} height={zone.h}
                  fill="#2370cd" fillOpacity={maxXg === 0 ? 0 : 0.05 + 0.5 * (z.xg / maxXg)}
                  stroke="#ffffff" strokeWidth={0.3}
                >
                  <title>
                    {`${zone.label}: ${z.shots} shots, ${z.goals} goals, ${z.xg.toFixed(1)} xG (${Math.round(share * 100)}% of his xG)`}
                  </title>
                </rect>
                <text
                  x={zone.x + zone.w / 2} y={zone.y + zone.h / 2}
                  textAnchor="middle" dominantBaseline="middle"
                  fontSize={3} fill="#374151" pointerEvents="none"
                >
                  {Math.round(share * 100)}%
                </text>
              </g>
            )
          })}
        </g>

        <Rink />

        {drawn.map((s) => (
          <circle
            key={`${s.game_id}-${s.event_id}`}
            cx={toScreenX(s.y_norm)} cy={toScreenY(s.x_norm)}
            r={0.5 + 2.5 * Math.sqrt(s.xg)}
            fill={s.is_goal ? '#dc2626' : 'none'}
            stroke={s.is_goal ? '#ffffff' : '#374151'}
            strokeWidth={s.is_goal ? 0.3 : 0.25}
            strokeOpacity={s.is_goal ? 1 : 0.7}
          >
            <title>{`${s.game_date}: ${s.shot_type ?? 'unknown'}, ${(s.xg * 100).toFixed(1)}% xG${s.is_goal ? ', GOAL' : ''}`}</title>
          </circle>
        ))}
      </svg>
      <p className="mt-3 text-xs leading-relaxed text-slate-500">
        <span className="text-red-600">●</span> goal · ○ no goal · dot size = xG · shading and % = share of his total xG by zone
        {outside > 0 && ` · ${outside} shot${outside === 1 ? '' : 's'} from outside the zone not shown`}
      </p>

    </Card>
  )
}
