import { memo, useRef, useState } from 'react'
import { Icon } from '#/components/ui/icon'
import { useInView } from '#/hooks/use-in-view'
import { peekThumbnail, useThumbnail } from '#/hooks/use-thumbnail'
import { cn } from '#/lib/cn'
import { formatDuration } from '#/lib/format'
import { isVideo, type DecryptedItem } from '#/lib/vault/decrypt'

type PhotoTileProps = {
  photo: DecryptedItem
  selected: boolean
  selecting: boolean
  onOpen: (photo: DecryptedItem) => void
  onToggle: (id: string) => void
  badge?: string | null
}

export const PhotoTile = memo(function PhotoTile({ photo, selected, selecting, onOpen, onToggle, badge }: PhotoTileProps) {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useInView(ref)
  const url = useThumbnail(photo, visible)
  const id = photo.item.id
  const [instant] = useState(() => peekThumbnail(id) !== null)

  return (
    <div
      ref={ref}
      className={cn('group relative size-full cursor-pointer overflow-hidden', selected ? 'bg-brand-soft' : 'bg-band')}
      onClick={() => (selecting ? onToggle(id) : onOpen(photo))}
    >
      <div
        className={cn(
          'size-full overflow-hidden transition-[scale,border-radius] duration-150',
          selected && 'scale-[0.86] rounded-xl',
        )}
      >
        {url ? (
          <img
            src={url}
            alt={photo.meta.name}
            className={cn('size-full object-cover', !instant && 'animate-fade')}
            draggable={false}
          />
        ) : photo.item.thumb ? (
          <div className="size-full bg-hover" />
        ) : (
          <div className="grid size-full place-items-center text-muted">
            <Icon name="hide_image" className="size-5" />
          </div>
        )}
      </div>
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-20 bg-linear-to-b from-scrim/45 to-transparent transition-opacity',
          selected ? 'opacity-0' : selecting ? 'opacity-60' : 'opacity-0 group-hover:opacity-100',
        )}
      />
      {isVideo(photo) ? (
        <span className="pointer-events-none absolute top-2 right-2 flex items-center gap-1 text-[12px] font-medium text-white tabular-nums drop-shadow">
          {photo.meta.duration ? formatDuration(photo.meta.duration) : null}
          <Icon name="play_arrow_fill" className="size-4" />
        </span>
      ) : null}
      {badge ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim/70 to-transparent px-2 pt-6 pb-1.5 text-[12px] font-medium text-white tabular-nums">
          {badge}
        </span>
      ) : photo.flags.favorite ? (
        <Icon name="star_fill" className="pointer-events-none absolute bottom-2 left-2 size-4 text-white drop-shadow" />
      ) : null}
      <button
        type="button"
        aria-label={selected ? 'Deselect' : 'Select'}
        aria-pressed={selected}
        onClick={(event) => {
          event.stopPropagation()
          onToggle(id)
        }}
        className={cn(
          'absolute top-2 left-2 grid size-6 place-items-center rounded-full transition-opacity',
          selected
            ? 'bg-brand text-on-brand opacity-100'
            : 'border-2 border-white text-transparent hover:bg-white/25 focus-visible:opacity-100',
          !selected && (selecting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'),
        )}
      >
        <Icon name="check" className="size-4" />
      </button>
    </div>
  )
})
