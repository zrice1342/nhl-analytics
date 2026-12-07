import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Scope, TeamShotMap as TeamShotMapData } from '../api/types'
import Card from './Card'
import { BOARDS, toScreenX, toScreenY } from '../rink'
import Rink from './Rink'
import { scopeParams } from '../hooks/useScope'

// Grid covering the offensive zone in feet (matches dbt agg_team_shot_bins)
const X_BINS = Array.from({ length: 15 }, (_, i) => 25 + 5 * i) // 25..95
const Y_BINS = Array.from({ length: 18 }, (_, i) => -45 + 5 * i) // -45..40
const SIGMA_BINS = 1.5 // Gaussian smoothing, 7.5 ft: ~3,000 shots a season supports a density, not raw 5 ft cells
const RADIUS = 3

// The site's diverging pair, by what is good for this team: blue = better than league,
// red = worse. More shots taken is good (offence); more shots allowed is bad (defence).
const NEUTRAL = [0xef, 0xef, 0xef]
const BETTER = [0x2f, 0x6f, 0xc6]
const WORSE = [0xe0, 0x48, 0x4e]

type Grid = number[][] // [xIndex][yIndex]

function toGrid(data: TeamShotMapData, pick: (b: TeamShotMapData['bins'][number]) => number): Grid {
  const grid = X_BINS.map(() => Y_BINS.map(() => 0))
  for (const b of data.bins) {
    const i = X_BINS.indexOf(b.x_bin)
    const j = Y_BINS.indexOf(b.y_bin)
    if (i >= 0 && j >= 0) grid[i][j] += pick(b)
  }
  return grid
}

/** Gaussian blur; dividing by the kernel weight that fell inside the grid keeps edges from fading */
function smooth(grid: Grid): Grid {
  return grid.map((row, i) =>
    row.map((_, j) => {
      let sum = 0
      let weight = 0
      for (let di = -RADIUS; di <= RADIUS; di++) {
        for (let dj = -RADIUS; dj <= RADIUS; dj++) {
          const v = grid[i + di]?.[j + dj]
          if (v === undefined) continue
          const w = Math.exp(-(di * di + dj * dj) / (2 * SIGMA_BINS * SIGMA_BINS))
          sum += w * v
          weight += w
        }
      }
      return sum / weight
    }),
  )
}

const perHour = (grid: Grid, seconds: number) => grid.map((row) => row.map((v) => (3600 * v) / seconds))

function color(t: number) {
  // t in [-1, 1], positive = better for the team: linear blend from gray toward one pole
  const pole = t > 0 ? BETTER : WORSE
  const k = Math.min(1, Math.abs(t))
  const [r, g, b] = NEUTRAL.map((n, idx) => Math.round(n + (pole[idx] - n) * k))
  return `rgb(${r}, ${g}, ${b})`
}

function RinkMap({
  title,
  diff,
  team,
  league,
  scale,
  moreIsBetter,
}: {
  title: string
  diff: Grid
  team: Grid
  league: Grid
  scale: number
  /** offence: more shots than league is good; defence: more allowed is bad */
  moreIsBetter: boolean
}) {
  const clipId = useId()
  const sign = moreIsBetter ? 1 : -1
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-medium text-slate-700">{title}</figcaption>
      <svg viewBox="-42.5 0 85 75" className="w-full" role="img" aria-label={title}>
        <defs>
          <clipPath id={clipId}>
            <path d={BOARDS} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {X_BINS.map((x, i) =>
            Y_BINS.map((y, j) => {
              const rel = league[i][j] > 0 ? diff[i][j] / league[i][j] : 0
              return (
                <rect
                  key={`${x},${y}`}
                  // cell [x, x+5) by [y, y+5) in data feet -> screen (x and y swap, both flip)
                  x={toScreenX(y + 5)}
                  y={toScreenY(x + 5)}
                  width={5}
                  height={5}
                  fill={color((sign * diff[i][j]) / scale)}
                >
                  <title>
                    {`${team[i][j].toFixed(2)} vs league ${league[i][j].toFixed(2)} shots/60 here (${rel >= 0 ? '+' : ''}${Math.round(rel * 100)}%)`}
                  </title>
                </rect>
              )
            }),
          )}
        </g>
        <Rink />
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        <span>{moreIsBetter ? 'Fewer shots than league' : 'Fewer allowed than league'}</span>
        <span
          className="h-2.5 w-24 rounded-full"
          style={{
            background: `linear-gradient(to right, ${color(-sign)}, ${color(0)}, ${color(sign)})`,
          }}
          aria-hidden
        />
        <span>{moreIsBetter ? 'More shots' : 'More allowed'}</span>
      </div>
    </figure>
  )
}

export default function TeamShotMap({ teamId, scope }: { teamId: number; scope: Scope }) {
  const { data, error, isPending } = useQuery({
    queryKey: ['team', teamId, 'shot-map', scope.season, scope.gameType],
    queryFn: ({ signal }) => getJson<TeamShotMapData>(`/teams/${teamId}/shot-map`, scopeParams(scope), signal),
  })

  if (error) return <p className="text-red-600">Failed to load shot map: {error.message}</p>
  if (isPending) return <Card title="Shot map"><p className="text-sm text-slate-500">Loading shot map…</p></Card>
  if (data.team_toi_5v5_seconds === 0) return null

  // smooth counts first, then divide by time: rates of smoothed counts, not smoothed noisy rates
  const league = perHour(smooth(toGrid(data, (b) => b.league_shots)), data.league_toi_5v5_seconds)
  const forRate = perHour(smooth(toGrid(data, (b) => b.shots_for)), data.team_toi_5v5_seconds)
  const againstRate = perHour(smooth(toGrid(data, (b) => b.shots_against)), data.team_toi_5v5_seconds)
  const diffFor = forRate.map((row, i) => row.map((v, j) => v - league[i][j]))
  const diffAgainst = againstRate.map((row, i) => row.map((v, j) => v - league[i][j]))
  // one shared scale so both maps' colors mean the same thing
  const scale = Math.max(...diffFor.flat().map(Math.abs), ...diffAgainst.flat().map(Math.abs)) || 1

  const total = (g: Grid) => g.flat().reduce((a, b) => a + b, 0)
  const pctVsLeague = (g: Grid) => {
    const r = total(g) / total(league) - 1
    return `${r >= 0 ? '+' : ''}${Math.round(r * 100)}%`
  }

  return (
    <Card
      title="5v5 shot locations vs league average"
      subtitle={`Unblocked shots per 60, smoothed. Volume: ${pctVsLeague(forRate)} taken, ${pctVsLeague(againstRate)} allowed vs league.${
        scope.gameType === 3 ? ' Playoff samples are small; read big patterns only.' : ''
      }`}
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <RinkMap title="Offence: where they shoot from" diff={diffFor} team={forRate} league={league} scale={scale} moreIsBetter />
        <RinkMap
          title="Defence: where opponents shoot from"
          diff={diffAgainst}
          team={againstRate}
          league={league}
          scale={scale}
          moreIsBetter={false}
        />
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Blue is better than league, red is worse: on offence that means more shots, on defence fewer allowed. Hover a
        spot for exact rates. Coordinates are recorded by arena scorers, so some rink bias remains.
      </p>
    </Card>
  )
}
