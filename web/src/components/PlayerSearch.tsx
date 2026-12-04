import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getJson } from '../api/client'
import type { PlayerSearchResult } from '../api/types'
import { useDebounced } from '../hooks/useDebounced'

/** type-ahead player picker (combobox pattern: arrow keys + Enter, Escape closes) */
export default function PlayerSearch({
  placeholder = 'Search players…',
  onSelect,
}: {
  placeholder?: string
  onSelect: (player: PlayerSearchResult) => void
}) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const listId = useId()
  const query = useDebounced(text.trim(), 200)

  const { data: results = [] } = useQuery({
    queryKey: ['player-search', query],
    queryFn: ({ signal }) => getJson<PlayerSearchResult[]>('/players/search', { q: query }, signal),
    enabled: query.length >= 2,
    staleTime: 60 * 60 * 1000,
  })

  function choose(p: PlayerSearchResult) {
    onSelect(p)
    setText('')
    setOpen(false)
  }

  const showList = open && query.length >= 2 && results.length > 0

  return (
    <div className="relative w-full max-w-xs">
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setHighlight(0)
        }}
        onFocus={() => setOpen(true)}
        // delay so a click on a result lands before the list closes
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showList) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setHighlight((h) => Math.min(h + 1, results.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setHighlight((h) => Math.max(h - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            choose(results[highlight])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-md bg-white text-sm shadow-lg ring-1 ring-slate-200"
        >
          {results.map((p, i) => (
            <li
              key={p.player_id}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
              onMouseEnter={() => setHighlight(i)}
              className={`flex cursor-pointer justify-between px-3 py-1.5 ${i === highlight ? 'bg-sky-50' : ''}`}
            >
              <span className="text-slate-900">{p.full_name}</span>
              <span className="text-xs text-slate-400">
                {p.position} · {p.team_abbrev}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
