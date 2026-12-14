import { useCallback, useMemo, useState } from 'react'

export function useSelection() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())

  const toggle = useCallback((id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const setMany = useCallback((ids: string[], value: boolean) => {
    setSelected((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (value) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }, [])

  const clear = useCallback(() => setSelected(new Set()), [])

  return useMemo(() => ({ selected, active: selected.size > 0, toggle, setMany, clear }), [selected, toggle, setMany, clear])
}
