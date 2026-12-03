import Tooltip from './Tooltip'

export interface Stat<T> {
  label: string
  description?: string
  render: (row: T) => string | number
}

/** a titled row of stat tiles: label on top, value below in plain text ink */
export default function StatGrid<T>({ title, stats, row }: { title: string; stats: Stat<T>[]; row: T }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</h3>
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100">
            <dt className="text-xs text-slate-500">
              {s.description ? <Tooltip text={s.description}>{s.label}</Tooltip> : s.label}
            </dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{s.render(row)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
