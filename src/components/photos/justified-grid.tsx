import { useMemo, useRef, type ReactNode } from 'react'
import { useElementSize } from '#/hooks/use-element-size'

type JustifiedGridProps<T> = {
  items: T[]
  getKey: (item: T) => string
  getAspectRatio: (item: T) => number
  renderItem: (item: T) => ReactNode
  gap?: number
}

type Row<T> = { items: T[]; height: number; fill: boolean }

function targetHeight(width: number): number {
  if (width < 640) return 140
  if (width < 1024) return 180
  return 220
}

function layoutRows<T>(items: T[], aspect: (item: T) => number, width: number, gap: number): Row<T>[] {
  const target = targetHeight(width)
  const heightFor = (count: number, ratio: number) => (width - gap * (count - 1)) / ratio
  const rows: Row<T>[] = []
  let row: T[] = []
  let ratio = 0

  for (const item of items) {
    const next = aspect(item)
    if (row.length && (ratio + next) * target + gap * row.length > width) {
      const without = heightFor(row.length, ratio)
      const withItem = heightFor(row.length + 1, ratio + next)
      if (Math.abs(withItem - target) < Math.abs(without - target)) {
        rows.push({ items: [...row, item], height: withItem, fill: true })
        row = []
        ratio = 0
        continue
      }
      rows.push({ items: row, height: without, fill: true })
      row = []
      ratio = 0
    }
    row.push(item)
    ratio += next
  }

  if (row.length) rows.push({ items: row, height: Math.min(target, heightFor(row.length, ratio)), fill: false })
  return rows
}

export function JustifiedGrid<T>({ items, getKey, getAspectRatio, renderItem, gap = 4 }: JustifiedGridProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useElementSize(ref)
  const rows = useMemo(
    () => layoutRows(items, getAspectRatio, width || 1024, gap),
    [items, getAspectRatio, width, gap],
  )

  return (
    <div ref={ref} className="flex flex-col" style={{ gap }}>
      {rows.map((row) => (
        <div key={getKey(row.items[0]!)} className="flex" style={{ gap, height: row.height }}>
          {row.items.map((item) => {
            const aspect = getAspectRatio(item)
            return (
              <div
                key={getKey(item)}
                className="min-w-0"
                style={row.fill ? { flex: `${aspect} 1 0` } : { width: aspect * row.height, flex: 'none' }}
              >
                {renderItem(item)}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
