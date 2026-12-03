import { useSearchParams } from 'react-router'

/** the active tab, kept in ?tab= so links and refreshes keep it; the default tab leaves the URL clean */
export function useTab<T extends string>(tabs: readonly T[], fallback: T) {
  const [searchParams, setSearchParams] = useSearchParams()
  const raw = searchParams.get('tab')
  const tab = tabs.find((t) => t === raw) ?? fallback

  const setTab = (next: T) =>
    setSearchParams(
      (params) => {
        if (next === fallback) params.delete('tab')
        else params.set('tab', next)
        return params
      },
      { replace: true },
    )

  return [tab, setTab] as const
}
