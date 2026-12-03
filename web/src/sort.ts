import type { SortOrder } from './api/types'

export type SortValue = number | string | null

/** stable sort with nulls last in both directions (same as the API's "nulls last") */
export function sortRows<T>(rows: readonly T[], value: (row: T) => SortValue, order: SortOrder): T[] {
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null) return y === null ? 0 : 1
    if (y === null) return -1
    const diff = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return order === 'asc' ? diff : -diff
  })
}

/** W > OT loss > L, for sorting results */
export const resultRank = (r: string) => (r === 'W' ? 2 : r === 'OTL' ? 1 : 0)
