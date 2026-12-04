import { Download, Star, Trash2, X } from 'lucide-react'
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
        <X className="size-6" />
      </IconButton>
      <p className="text-lg font-medium">{count} selected</p>
      <div className="ml-auto flex items-center gap-1">
        {busy ? <Spinner className="mr-2 size-4 text-brand" /> : null}
        <IconButton label={allFavorite ? 'Remove from favorites' : 'Add to favorites'} onClick={onFavorite} disabled={busy}>
          <Star className={allFavorite ? 'size-5 fill-current' : 'size-5'} />
        </IconButton>
        <IconButton label="Download" onClick={onDownload} disabled={busy}>
          <Download className="size-5" />
        </IconButton>
        <IconButton label="Delete" onClick={onDelete} disabled={busy}>
          <Trash2 className="size-5" />
        </IconButton>
      </div>
    </div>
  )
}
