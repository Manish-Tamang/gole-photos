import { Icon } from '#/components/ui/icon'
import { IconButton } from '#/components/ui/icon-button'
import { Spinner } from '#/components/ui/spinner'

type SelectionBarProps = {
  count: number
  busy: boolean
  allFavorite: boolean
  onClear: () => void
  onFavorite: () => void
  onDownload: () => void
  onDelete: () => void
}

export function SelectionBar({ count, busy, allFavorite, onClear, onFavorite, onDownload, onDelete }: SelectionBarProps) {
  return (
    <div className="flex h-16 shrink-0 items-center gap-2 pr-3 pl-4">
      <IconButton label="Clear selection" onClick={onClear}>
        <Icon name="close" className="size-6" />
      </IconButton>
      <p className="text-lg font-medium">{count} selected</p>
      <div className="ml-auto flex items-center gap-1">
        {busy ? <Spinner className="mr-2 size-4 text-brand" /> : null}
        <IconButton label={allFavorite ? 'Remove from favorites' : 'Add to favorites'} onClick={onFavorite} disabled={busy}>
          <Icon name={allFavorite ? 'star_fill' : 'star'} className="size-5" />
        </IconButton>
        <IconButton label="Download" onClick={onDownload} disabled={busy}>
          <Icon name="download" className="size-5" />
        </IconButton>
        <IconButton label="Delete" onClick={onDelete} disabled={busy}>
          <Icon name="delete" className="size-5" />
        </IconButton>
      </div>
    </div>
  )
}
