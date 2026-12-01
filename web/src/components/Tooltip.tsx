import type { ReactNode } from 'react'

interface TooltipProps {
  text: string
  children: ReactNode
}

export default function Tooltip({ text, children }: TooltipProps) {
  return (
    <span className="group relative inline-flex cursor-help underline decoration-dotted underline-offset-4">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute right-0 top-full z-10 mt-1 w-64 rounded bg-gray-900 px-2.5 py-2 text-left text-xs font-normal leading-snug text-white no-underline opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  )
}
