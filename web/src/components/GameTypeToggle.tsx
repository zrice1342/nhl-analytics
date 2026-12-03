import type { GameType } from '../api/types'

const OPTIONS: { value: GameType; label: string }[] = [
  { value: 2, label: 'Regular season' },
  { value: 3, label: 'Playoffs' },
]

export default function GameTypeToggle({ value, onChange }: { value: GameType; onChange: (v: GameType) => void }) {
  return (
    <div className="inline-flex rounded border text-sm" role="group" aria-label="Game type">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1 ${o.value === value ? 'bg-gray-900 text-white' : 'hover:bg-gray-100'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}