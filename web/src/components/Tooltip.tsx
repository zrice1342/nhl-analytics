import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface TooltipProps {
  text: string
  children: ReactNode
}

const WIDTH = 256 // px, matches w-64
const GAP = 6 // px between trigger and bubble
const MARGIN = 8 // px kept clear of the viewport edge
const ROOM_BELOW = 120 // px; with less space than this under the trigger, open upwards

// The bubble is portaled to <body> with position: fixed, so scroll containers and
// overflow-hidden cards (tables, the game log) can't clip it.
export default function Tooltip({ text, children }: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null)
  const [style, setStyle] = useState<CSSProperties | null>(null)
  const id = useId()

  function show() {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    // centre under the trigger, then clamp so it never runs off either side of the screen
    const left = Math.min(Math.max(MARGIN, r.left + r.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - MARGIN)
    const vertical =
      window.innerHeight - r.bottom < ROOM_BELOW
        ? { bottom: window.innerHeight - r.top + GAP }
        : { top: r.bottom + GAP }
    setStyle({ position: 'fixed', left, width: WIDTH, ...vertical })
  }

  const hide = () => setStyle(null)

  // a fixed bubble would detach from its trigger on scroll, so close it instead
  useEffect(() => {
    if (!style) return
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [style])

  return (
    <>
      <span
        ref={triggerRef}
        aria-describedby={style ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-flex cursor-help underline decoration-slate-400 decoration-dotted underline-offset-4"
      >
        {children}
      </span>
      {style &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={style}
            className="pointer-events-none z-50 rounded-lg bg-slate-900 px-3 py-2 text-left text-xs font-normal normal-case leading-snug tracking-normal text-white shadow-lg"
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  )
}
