import type { ReactNode } from 'react'

interface CardProps {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  /** no inner padding, for edge-to-edge tables; the header keeps its padding */
  flush?: boolean
  className?: string
  children: ReactNode
}

export default function Card({ title, subtitle, actions, flush = false, className = '', children }: CardProps) {
  return (
    <section className={`rounded-xl bg-white shadow-sm ring-1 ring-slate-200 ${flush ? 'overflow-hidden' : 'p-5'} ${className}`}>
      {(title || actions) && (
        <header className={`flex flex-wrap items-start justify-between gap-3 ${flush ? 'px-5 py-4' : 'mb-4'}`}>
          <div>
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}
