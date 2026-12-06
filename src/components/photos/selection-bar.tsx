import { Icon } from '#/components/ui/icon'
import { IconButton } from '#/components/ui/icon-button'
import { Menu } from '#/components/ui/menu'
import { Spinner } from '#/components/ui/spinner'

type SelectionBarProps = {
  count: number
  busy: boolean
  inBin: boolean
  inAlbum: boolean
  allFavorite: boolean
  allArchived: boolean
  onClear: () => void
  onFavorite: () => void
  onAddToAlbum: () => void
  onDownload: () => void
  onArchive: () => void
  onRemoveFromAlbum: () => void
  onBin: () => void
  onRestore: () => void
  onDeleteForever: () => void
}

export function SelectionBar(props: SelectionBarProps) {
  const { count, busy, inBin, inAlbum, allFavorite, allArchived } = props
  return (
    <div className="flex h-16 shrink-0 items-center gap-2 pr-3 pl-4">
      <IconButton label="Clear selection" onClick={props.onClear}>
        <Icon name="close" className="size-6" />
      </IconButton>
      <p className="text-lg font-medium">{count} selected</p>
      <div className="ml-auto flex items-center gap-1">
        {busy ? <Spinner className="mr-2 size-4 text-brand" /> : null}
        {inBin ? (
          <>
            <IconButton label="Restore" onClick={props.onRestore} disabled={busy}>
              <Icon name="restore_from_trash" className="size-5" />
            </IconButton>
            <IconButton label="Delete forever" onClick={props.onDeleteForever} disabled={busy}>
              <Icon name="delete_forever" className="size-5" />
            </IconButton>
          </>
        ) : (
          <>
            <IconButton label={allFavorite ? 'Remove from favorites' : 'Add to favorites'} onClick={props.onFavorite} disabled={busy}>
              <Icon name={allFavorite ? 'star_fill' : 'star'} className="size-5" />
            </IconButton>
            <IconButton label="Add to album" onClick={props.onAddToAlbum} disabled={busy}>
              <Icon name="photo_album" className="size-5" />
            </IconButton>
            <IconButton label="Download" onClick={props.onDownload} disabled={busy}>
              <Icon name="download" className="size-5" />
            </IconButton>
            <IconButton label="Move to bin" onClick={props.onBin} disabled={busy}>
              <Icon name="delete" className="size-5" />
            </IconButton>
            <Menu
              trigger={({ toggle }) => (
                <IconButton label="More" onClick={toggle} disabled={busy}>
                  <Icon name="more_vert" className="size-5" />
                </IconButton>
              )}
              items={[
                {
                  label: allArchived ? 'Unarchive' : 'Archive',
                  icon: <Icon name={allArchived ? 'unarchive' : 'archive'} className="size-5" />,
                  onSelect: props.onArchive,
                },
                ...(inAlbum
                  ? [{ label: 'Remove from album', icon: <Icon name="close" className="size-5" />, onSelect: props.onRemoveFromAlbum }]
                  : []),
              ]}
            />
          </>
        )}
      </div>
    </div>
  )
}
