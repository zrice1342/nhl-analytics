import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { SeasonInfo } from '../api/types'
import { SeasonsContext } from '../seasons'
import PageSkeleton from './PageSkeleton'

/** loads /seasons once; pages render only when the default season is known */
export default function SeasonsProvider({ children }: { children: ReactNode }) {
  const { data, error, isPending } = useQuery({
    queryKey: ['seasons'],
    queryFn: ({ signal }) => getJson<SeasonInfo[]>('/seasons', {}, signal),
    staleTime: 60 * 60 * 1000,
  })

  if (error) return <p className="text-red-600">Failed to load seasons: {error.message}</p>
  if (isPending) return <PageSkeleton media={false} />
  if (data.length === 0) return <p className="text-slate-500">No season data yet.</p>
  return <SeasonsContext.Provider value={data}>{children}</SeasonsContext.Provider>
}
