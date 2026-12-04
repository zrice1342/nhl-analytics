import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { getJson } from '../api/client'
import type { PlayerSearchResult, Team } from '../api/types'
import { useDebounced } from '../hooks/useDebounced'
import { gameTypeSearch, useGameType } from '../hooks/useGameType'

interface Option {
  key: string
  kind: 'team' | 'player'
  label: string
  detail: string
  path: string
}

const MAX_TEAMS = 4

/** lower-case without accents, so "montreal" matches "Montréal" */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * Jump straight to any team, skater or goalie. Teams (32) are filtered in the browser;
 * players come from /players/search. Press "/" anywhere to focus it.
 */
export default function GlobalSearch() {
  const navigate = useNavigate()
  const [gameType] = useGameType()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const query = useDebounced(text.trim(), 200)
  // teams filter as you type (no request), players wait for a pause
  const typed = fold(text.trim())

  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: ({ signal }) => getJson<Team[]>('/teams', {}, signal),
    staleTime: Infinity,
  })
  const { data: players = [], isFetching } = useQuery({
    queryKey: ['player-search', query],
    queryFn: ({ signal }) => getJson<PlayerSearchResult[]>('/players/search', { q: query }, signal),
    enabled: query.length >= 2,
    staleTime: 60 * 60 * 1000,
  })

  // "/" focuses the search unless you're already typing somewhere
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      const typing = target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const teamOptions: Option[] =
    typed.length >= 2
      ? teams
          .filter((t) => fold(t.full_name).includes(typed) || fold(t.abbrev).startsWith(typed))
          .slice(0, MAX_TEAMS)
          .map((t) => ({ key: `t${t.team_id}`, kind: 'team', label: t.full_name, detail: t.abbrev, path: `/teams/${t.team_id}` }))
      : []
  // results for an older query would be misleading while a new one loads
  const playerOptions: Option[] =
    query.length >= 2 && fold(query) === typed
      ? players.map((p) => ({
          key: `p${p.player_id}`,
          kind: 'player',
          label: p.full_name,
          detail: `${p.is_goalie ? 'Goalie' : p.position} · ${p.team_abbrev}`,
          path: `/players/${p.player_id}`,
        }))
      : []
  const options = [...teamOptions, ...playerOptions]
  const active = Math.min(highlight, Math.max(options.length - 1, 0))
  const waiting = typed.length >= 2 && (fold(query) !== typed || isFetching)
  const showList = open && typed.length >= 2

  function go(option: Option) {
    navigate({ pathname: option.path, search: gameTypeSearch(gameType) })
    setText('')
    setOpen(false)
    inputRef.current?.blur()
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
      return
    }
    if (!showList || options.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((active + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((active - 1 + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(options[active])
    }
  }

  const renderGroup = (title: string, group: Option[], offset: number) =>
    group.length > 0 && (
      <li role="presentation">
        <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">{title}</div>
        <ul role="group" aria-label={title}>
          {group.map((o, i) => {
            const index = offset + i
            return (
              <li
                key={o.key}
                id={`${listId}-${o.key}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(e) => e.preventDefault()} // keep focus so the click lands
                onClick={() => go(o)}
                onMouseEnter={() => setHighlight(index)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5 ${
                  index === active ? 'bg-sky-50' : ''
                }`}
              >
                <span className="truncate text-slate-900">{o.label}</span>
                <span className="shrink-0 text-xs text-slate-400">{o.detail}</span>
              </li>
            )
          })}
        </ul>
      </li>
    )

  return (
    <div className="relative w-full sm:w-64">
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search players and teams"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && options[active] ? `${listId}-${options[active].key}` : undefined}
        placeholder="Search players & teams"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setHighlight(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full rounded-md bg-slate-800 py-1.5 pl-3 pr-8 text-sm text-white placeholder:text-slate-400 focus:bg-slate-700 focus:outline-2 focus:outline-sky-500"
      />
      {!text && (
        <kbd
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-600 px-1.5 text-[11px] text-slate-400"
          aria-hidden
        >
          /
        </kbd>
      )}
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute right-0 z-30 mt-1 max-h-96 w-full min-w-72 overflow-auto rounded-md bg-white pb-1 text-sm shadow-lg ring-1 ring-slate-200"
        >
          {renderGroup('Teams', teamOptions, 0)}
          {renderGroup('Players', playerOptions, teamOptions.length)}
          {options.length === 0 && (
            <li role="presentation" className="px-3 py-2 text-slate-500">
              {waiting ? 'Searching…' : 'No players or teams found.'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
