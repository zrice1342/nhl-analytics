import type { SortOrder } from '../api/types'
import Tooltip from './Tooltip'

interface SortableThProps {
  label: string
  description?: string
  active: boolean
  order: SortOrder
  onClick: () => void
  align?: 'left' | 'right'
  /** padding etc., which differs per table */
  className?: string
}

export default function SortableTh({ label, description, active, order, onClick, align = 'right', className = '' }: SortableThProps) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      className={`uppercase tracking-wide ${active ? 'font-semibold text-slate-900' : 'hover:text-slate-900'}`}
    >
      {label}
      <span className="ml-0.5 inline-block w-2 text-sky-600" aria-hidden>
        {active ? (order === 'desc' ? '▾' : '▴') : ''}
      </span>
    </button>
  )
  return (
    <th
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
      className={`whitespace-nowrap py-2.5 font-medium ${align === 'right' ? 'text-right' : 'text-left'} ${
        active ? 'bg-sky-50' : ''
      } ${className}`}
    >
      {description ? <Tooltip text={description}>{button}</Tooltip> : button}
    </th>
  )
}
