import { useState } from 'react'
import type { SortOrder } from '../api/types'

/** click the active column to flip direction; a new column starts in its natural direction */
export function useSort<K extends string>(initialKey: K, initialOrder: SortOrder = 'desc') {
  const [key, setKey] = useState<K>(initialKey)
  const [order, setOrder] = useState<SortOrder>(initialOrder)

  function toggle(next: K, firstOrder: SortOrder = 'desc') {
    if (next === key) {
      setOrder(order === 'desc' ? 'asc' : 'desc')
    } else {
      setKey(next)
      setOrder(firstOrder)
    }
  }

  return { key, order, toggle }
}
