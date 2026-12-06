import type { ReactNode } from 'react'
import RinkLines from './RinkLines'

interface PageHeroProps {
  title: ReactNode
  /** small line above the title, e.g. "2026–27 regular season" */
  eyebrow?: ReactNode
  subtitle?: ReactNode
  /** season / game-type controls etc., top right */
  actions?: ReactNode
  /** a headshot or logo left of the title */
  media?: ReactNode
  /** team colour: a glow behind the title and a stripe along the bottom */
  accent?: string
  /** content inside the band under the title (back link goes in `back`) */
  children?: ReactNode
  back?: ReactNode
}

/**
 * The dark "arena" band at the top of every page: navy ice with faint rink lines, the
 * page title in the display font, and an optional team colour. It spans the full window
 * width even though it sits inside the centred <main>.
 */
export default function PageHero({ title, eyebrow, subtitle, actions, media, accent, children, back }: PageHeroProps) {
  return (
    <section
      className="relative left-1/2 -mt-8 mb-8 w-screen -translate-x-1/2 overflow-hidden bg-[#0b1730] text-white"
      style={accent ? { borderBottom: `4px solid ${accent}` } : undefined}
    >
      {/* ice: a soft spotlight, the team's colour glowing from the left, then the rink */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            accent ? `radial-gradient(ellipse 60% 120% at 0% 50%, ${accent}55, transparent 70%)` : '',
            'radial-gradient(ellipse 80% 100% at 70% 0%, #1e3a8a66, transparent 70%)',
          ]
            .filter(Boolean)
            .join(', '),
        }}
      />
      <RinkLines className="pointer-events-none absolute -right-24 top-1/2 h-[140%] -translate-y-1/2 text-white opacity-[0.09] sm:right-0 sm:h-[170%]" />

      <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-6 sm:px-8">
        {back && <div className="mb-3 text-sm text-slate-300">{back}</div>}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {media}
            <div className="min-w-0">
              {eyebrow && <div className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">{eyebrow}</div>}
              <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-5xl">{title}</h1>
              {subtitle && <div className="mt-2 max-w-3xl text-sm text-slate-300">{subtitle}</div>}
            </div>
          </div>
          {actions}
        </div>
        {/* the row under the title (highlight cards, the compare picker) always takes a
            card's height, so every listing page's banner is the same size */}
        {children && <div className="mt-6 min-h-[5.75rem]">{children}</div>}
      </div>
    </section>
  )
}
