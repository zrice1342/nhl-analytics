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
// A mouse opens it on hover; a touch opens it on tap (tap again, or anywhere else, to
// close). Inside a button or link the tap belongs to that control (sorting a column, say).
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

  // the pointer that started the current click: hover handles the mouse, click handles touch
  const pointer = useRef('mouse')
  const inControl = () => !!triggerRef.current?.parentElement?.closest('button, a, [role="button"]')

  function tap() {
    if (pointer.current === 'mouse' || inControl()) return
    if (style) hide()
    else show()
  }

  // a fixed bubble would detach from its trigger on scroll, so close it instead
  useEffect(() => {
    if (!style) return
    // a tap anywhere outside the trigger closes it
    const outside = (e: PointerEvent) => {
      if (!triggerRef.current?.contains(e.target as Node)) hide()
    }
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      document.removeEventListener('pointerdown', outside)
    }
  }, [style])

  return (
    <>
      <span
        ref={triggerRef}
        aria-describedby={style ? id : undefined}
        onPointerDown={(e) => (pointer.current = e.pointerType)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
        onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
        onClick={tap}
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
