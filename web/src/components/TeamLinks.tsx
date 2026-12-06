import { Fragment } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { Team } from '../api/types'
import { useScopeSearch } from '../hooks/useScope'
import TeamLogo from './TeamLogo'

/**
 * "BOS/COL" -> a logo and link for each team page (logos are optional: `logos={false}`). Uses the same cached team list as the search
 * box (one request for the whole app); until it loads, the plain text shows.
 */
export default function TeamLinks({
  teams,
  className = '',
  logos = true,
}: {
  teams: string
  className?: string
  logos?: boolean
}) {
  const search = useScopeSearch()
  const { data } = useQuery({
    queryKey: ['teams'],
    queryFn: ({ signal }) => getJson<Team[]>('/teams', {}, signal),
    staleTime: Infinity,
  })
  const idByAbbrev = new Map(data?.map((t) => [t.abbrev, t.team_id]))

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {teams.split('/').map((abbrev, i) => {
        const id = idByAbbrev.get(abbrev)
        return (
          <Fragment key={abbrev}>
            {i > 0 && <span className="text-slate-300">/</span>}
            {logos && <TeamLogo abbrev={abbrev} className="h-5 w-5" />}
            {id === undefined ? (
              abbrev
            ) : (
              <Link
                to={{ pathname: `/teams/${id}`, search }}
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
