import { useId, type KeyboardEvent, type ReactNode } from 'react'

interface TabsProps<T extends string> {
  tabs: readonly { id: T; label: string }[]
  value: T
  onChange: (tab: T) => void
  /** the active tab's content */
  children: ReactNode
}

// WAI-ARIA tabs: role=tablist/tab/tabpanel, arrow keys move between tabs
export default function Tabs<T extends string>({ tabs, value, onChange, children }: TabsProps<T>) {
  const id = useId()
  const tabId = (t: T) => `${id}-tab-${t}`

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = tabs.findIndex((t) => t.id === value)
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length].id
    onChange(next)
    document.getElementById(tabId(next))?.focus()
  }

  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-6 border-b border-slate-200" onKeyDown={onKeyDown}>
        {tabs.map((t) => {
          const selected = t.id === value
          return (
            <button
              key={t.id}
              id={tabId(t.id)}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                selected ? 'border-sky-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={tabId(value)} className="space-y-6">
        {children}
      </div>
    </div>
  )
}
