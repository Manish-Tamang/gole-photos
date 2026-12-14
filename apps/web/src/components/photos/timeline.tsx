import { useCallback, useMemo } from 'react'
import { Icon } from '#/components/ui/icon'
import { cn } from '#/lib/cn'
import { aspectRatio, groupByMonth } from '#/lib/group'
import type { DecryptedItem } from '#/lib/vault/decrypt'
import type { Grouping } from '#/lib/views'
import { JustifiedGrid } from './justified-grid'
import { PhotoTile } from './photo-tile'

type TimelineProps = {
  photos: DecryptedItem[]
  selected: ReadonlySet<string>
  onOpen: (photo: DecryptedItem) => void
  onToggle: (id: string) => void
  onSelectMany: (ids: string[], value: boolean) => void
  grouping?: Grouping
  badge?: (photo: DecryptedItem) => string | null
}

const getKey = (photo: DecryptedItem) => photo.item.id

export function Timeline({ photos, selected, onOpen, onToggle, onSelectMany, grouping = 'captured', badge }: TimelineProps) {
  const months = useMemo(() => (grouping === 'none' ? [] : groupByMonth(photos, grouping)), [photos, grouping])
  const selecting = selected.size > 0

  const renderItem = useCallback(
    (photo: DecryptedItem) => (
      <PhotoTile
        photo={photo}
        selected={selected.has(photo.item.id)}
        selecting={selecting}
        onOpen={onOpen}
        onToggle={onToggle}
        badge={badge?.(photo)}
      />
    ),
    [selected, selecting, onOpen, onToggle, badge],
  )

  if (grouping === 'none') {
    return <JustifiedGrid items={photos} getKey={getKey} getAspectRatio={aspectRatio} renderItem={renderItem} />
  }

  return (
    <div className="grid gap-10">
      {months.map((month, monthIndex) => (
        <section key={month.key} data-month-label={month.short} data-month-year={month.year} className="grid gap-7">
          {monthIndex > 0 || months.length > 1 ? (
            <h2 className="text-[32px] leading-none font-normal tracking-[-0.02em]">{month.label}</h2>
          ) : null}
          {month.days.map((day) => {
            const ids = day.photos.map(getKey)
            const all = ids.every((id) => selected.has(id))
            return (
              <div key={day.key} data-day-label={day.label} className="group/day">
                <div className="mb-3 flex h-6 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={all ? `Deselect ${day.label}` : `Select ${day.label}`}
                    onClick={() => onSelectMany(ids, !all)}
                    className={cn(
                      'transition-all',
                      all || selecting
                        ? 'w-5 text-brand'
                        : 'w-0 overflow-hidden text-muted opacity-0 group-hover/day:w-5 group-hover/day:opacity-100 focus-visible:w-5 focus-visible:opacity-100',
                    )}
                  >
                    {all ? <Icon name="check_circle_fill" className="size-5" /> : <Icon name="radio_button_unchecked" className="size-5" />}
                  </button>
                  <h3 className="text-sm font-medium tracking-normal">{day.label}</h3>
                </div>
                <JustifiedGrid items={day.photos} getKey={getKey} getAspectRatio={aspectRatio} renderItem={renderItem} />
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
