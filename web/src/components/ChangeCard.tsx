import type { ChangeEvent } from '../api/types'
import { TONE_ARROW, TONE_CLASSES, bigFigures, changeTag } from '../changes'

/** the coloured tag on a change: "▲ More ice time" */
export function ChangeTag({ event, className = '' }: { event: Pick<ChangeEvent, 'change_type' | 'direction'>; className?: string }) {
  const { label, tone } = changeTag(event)
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${TONE_CLASSES[tone]} ${className}`}
    >
      {/* the arrow repeats the colour's meaning, so the tag never relies on colour alone */}
      <span aria-hidden className="text-[9px]">{TONE_ARROW[tone]}</span>
      {label}
    </span>
  )
}

/** before -> after in the display font, with what it measures underneath */
export function ChangeFigures({ event, large = false }: { event: ChangeEvent; large?: boolean }) {
  const figures = bigFigures(event)
  if (!figures) return null
  const size = large ? 'text-5xl' : 'text-3xl'
  return (
    <div>
      <div className={`flex items-baseline gap-2 font-display font-bold leading-none tabular-nums ${size}`}>
        {figures.before !== undefined && (
          <>
            <span className="text-slate-400">{figures.before}</span>
            <span className={`${large ? 'text-3xl' : 'text-xl'} text-slate-400`} aria-label="to">→</span>
          </>
        )}
        <span className="text-slate-900">{figures.after}</span>
      </div>
      <div className="mt-1 text-xs text-slate-500">{figures.unit}</div>
    </div>
  )
}
