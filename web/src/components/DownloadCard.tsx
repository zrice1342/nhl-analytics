import { useRef, useState } from 'react'
import type { Scope } from '../api/types'
import { useSeasons } from '../seasons'

// Share cards are drawn nightly for the newest regular season and served from the public
// cards bucket (cards/build.py). VITE_CARDS_URL is that bucket's public address, e.g.
// https://cards.hockeygdb.com: not a secret. Unset (local dev), the buttons don't show.
const CARDS_URL = import.meta.env.VITE_CARDS_URL as string | undefined

/**
 * "Share image": opens a preview of the 1080x1350 share card for this player, goalie,
 * team or change, with the download underneath. Shown only where a card exists: the
 * newest regular season, and (via available) an entity that qualifies for one.
 */
export default function DownloadCard({
  kind,
  id,
  scope,
  available = true,
}: {
  kind: 'player' | 'goalie' | 'team' | 'event'
  id: number | string
  /** the page's season: cards exist for the newest regular season only (not needed for events) */
  scope?: Scope
  available?: boolean
}) {
  const seasons = useSeasons()
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const current = !scope || (scope.gameType === 2 && scope.season === seasons[0]?.season)
  if (!CARDS_URL || !available || !current) return null
  const src = `${CARDS_URL}/portrait/${kind}/${id}.png`

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 hover:text-slate-900"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <path d="M4 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Zm2 0v8.6l2.3-2.3a1 1 0 0 1 1.4 0L12 12.6l.3-.3a1 1 0 0 1 1.4 0l.3.3V4H6Zm6 3a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" />
        </svg>
        Share image
      </button>

      <dialog
        ref={dialog}
        aria-label="Share image preview"
        // a click on the dimmed backdrop (the dialog element itself) closes it
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl bg-white p-0 shadow-xl backdrop:bg-slate-950/70"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Share image</h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4Z" />
            </svg>
          </button>
        </div>

        <div className="p-4">
          {/* 1080x1350: the box keeps that shape while the image loads */}
          <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-slate-900">
            {state === 'loading' && <div className="absolute inset-0 animate-pulse bg-slate-800" />}
            {state === 'failed' ? (
              <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-300">
                This image isn&rsquo;t available right now.
              </p>
            ) : (
              <img
                src={src}
                alt="Share card preview"
                loading="lazy"
                onLoad={() => setState('ready')}
                onError={() => setState('failed')}
                className="h-full w-full object-contain"
              />
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500">1080 × 1350, sized for Instagram and X. Updated every morning.</p>
          <a
            href={src}
            download
            aria-disabled={state !== 'ready'}
            className={`mt-3 flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 ${state === 'ready' ? '' : 'pointer-events-none opacity-50'}`}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
              <path d="M10 3a1 1 0 0 1 1 1v7.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L9 11.6V4a1 1 0 0 1 1-1ZM4 15a1 1 0 0 1 1 1h10a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1Z" />
            </svg>
            Download image
          </a>
        </div>
      </dialog>
    </>
  )
}
