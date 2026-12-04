import { Fragment } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Team } from '../api/types'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'

/**
 * "BOS/COL" -> a link to each team page. Uses the same cached team list as the search
 * box (one request for the whole app); until it loads, the plain text shows.
 */
export default function TeamLinks({ teams, className = '' }: { teams: string; className?: string }) {
  const [gameType] = useGameType()
  const { data } = useQuery({
    queryKey: ['teams'],
    queryFn: ({ signal }) => getJson<Team[]>('/teams', {}, signal),
    staleTime: Infinity,
  })
  const idByAbbrev = new Map(data?.map((t) => [t.abbrev, t.team_id]))

  return (
    <span className={className}>
      {teams.split('/').map((abbrev, i) => {
        const id = idByAbbrev.get(abbrev)
        return (
          <Fragment key={abbrev}>
            {i > 0 && '/'}
            {id === undefined ? (
              abbrev
            ) : (
              <Link
                to={{ pathname: `/teams/${id}`, search: gameTypeSearch(gameType) }}
                className="hover:text-sky-700 hover:underline"
              >
                {abbrev}
              </Link>
            )}
          </Fragment>
        )
      })}
    </span>
  )
}
