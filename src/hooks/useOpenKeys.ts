import { useState } from 'react'

/** Which rows of a list are expanded */
export function useOpenKeys<K>() {
  const [keys, setKeys] = useState<ReadonlySet<K>>(new Set())
  const toggle = (key: K, open: boolean) => setKeys(prev => {
    if (prev.has(key) === open) return prev
    const next = new Set(prev)
    if (open) next.add(key)
    else next.delete(key)
    return next
  })
  const openOnly = (list: K[]) => setKeys(new Set(list))
  return { keys, toggle, openOnly }
}
