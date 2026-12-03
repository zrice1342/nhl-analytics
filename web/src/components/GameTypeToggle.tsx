import type { GameType } from '../api/types'

const OPTIONS: { value: GameType; label: string }[] = [
  { value: 2, label: 'Regular season' },
  { value: 3, label: 'Playoffs' },
]

export default function GameTypeToggle({ value, onChange }: { value: GameType; onChange: (v: GameType) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-sm" role="group" aria-label="Game type">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 font-medium transition-colors ${
            o.value === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
