import { useEffect, useState } from 'react'
import PageHero from './PageHero'

/**
 * The page's shape while its data loads: the hero band with a placeholder title and
 * photo, then grey cards. The API sleeps when idle, so the first visit can wait 10-30
 * seconds for it to wake; after a few seconds the hero says so.
 */
export default function PageSkeleton({ media = true }: { media?: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div aria-busy="true" aria-live="polite">
      <PageHero
        media={media ? <span className="block h-24 w-24 animate-pulse rounded-full bg-white/10 sm:h-28 sm:w-28" /> : undefined}
        eyebrow={<span className="inline-block h-3 w-32 animate-pulse rounded bg-white/10" />}
        title={<span className="inline-block h-10 w-64 max-w-full animate-pulse rounded bg-white/15 align-middle" />}
        subtitle={
          slow ? (
            <span>Waking the stats server up: the first visit after a quiet spell takes up to half a minute.</span>
          ) : (
            <span className="sr-only">Loading</span>
          )
        }
      />
      <div className="space-y-6">
        <div className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
          <div className="h-72 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" />
        </div>
      </div>
    </div>
  )
}
