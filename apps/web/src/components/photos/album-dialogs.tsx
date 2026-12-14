import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { Icon } from '#/components/ui/icon'
import { Input } from '#/components/ui/input'
import { useSelection } from '#/hooks/use-selection'
import { useThumbnail } from '#/hooks/use-thumbnail'
import { cleanAlbumName, type AlbumSummary } from '#/lib/views'
import type { DecryptedItem } from '#/lib/vault/decrypt'
import { Timeline } from './timeline'

type NameDialogProps = {
  open: boolean
  title: string
  initial?: string
  taken: string[]
  onClose: () => void
  onDone: (name: string) => void
}

export function AlbumNameDialog({ open, title, initial = '', taken, onClose, onDone }: NameDialogProps) {
  const [name, setName] = useState(initial)
  useEffect(() => {
    if (open) setName(initial)
  }, [open, initial])
  const clean = cleanAlbumName(name)
  const clash = clean !== initial && taken.includes(clean)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (clean && !clash) onDone(clean)
  }

  return (
    <Dialog open={open} onClose={onClose} label={title} className="w-[min(92vw,420px)]">
      <form onSubmit={submit} className="grid gap-4 p-6">
        <h2 className="text-lg">{title}</h2>
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Album name" maxLength={80} autoFocus />
        {clash ? <p className="text-[13px] text-danger">You already have an album with this name.</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!clean || clash}>
            Done
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function AlbumCover({ photo, className }: { photo: DecryptedItem; className?: string }) {
  const url = useThumbnail(photo, true)
  return url ? (
    <img src={url} alt="" className={className ?? 'size-full object-cover'} draggable={false} />
  ) : (
    <div className="size-full animate-pulse bg-hover" />
  )
}

type PickerProps = { open: boolean; albums: AlbumSummary[]; onClose: () => void; onPick: (name: string) => void }

export function AlbumPickerDialog({ open, albums, onClose, onPick }: PickerProps) {
  const [naming, setNaming] = useState(false)
  useEffect(() => {
    if (!open) setNaming(false)
  }, [open])
  if (naming) {
    return (
      <AlbumNameDialog
        open={open}
        title="New album"
        taken={albums.map((album) => album.name)}
        onClose={() => setNaming(false)}
        onDone={onPick}
      />
    )
  }
  return (
    <Dialog open={open} onClose={onClose} label="Add to album" className="w-[min(92vw,420px)]">
      <div className="p-6 pb-3">
        <h2 className="text-lg">Add to album</h2>
      </div>
      <ul className="max-h-[60vh] overflow-y-auto px-3 pb-4">
        <li>
          <button type="button" onClick={() => setNaming(true)} className="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-hover">
            <span className="grid size-12 place-items-center rounded-lg bg-brand-soft text-on-brand-soft">
              <Icon name="add" className="size-6" />
            </span>
            <span className="text-sm font-medium">New album</span>
          </button>
        </li>
        {albums.map((album) => (
          <li key={album.name}>
            <button type="button" onClick={() => onPick(album.name)} className="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-hover">
              <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-band">
                <AlbumCover photo={album.cover} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{album.name}</span>
                <span className="block text-[13px] text-muted">
                  {album.count} {album.count === 1 ? 'item' : 'items'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

type AddPhotosProps = { open: boolean; album: string; photos: DecryptedItem[]; onClose: () => void; onAdd: (ids: string[]) => Promise<void> }

export function AddPhotosDialog({ open, album, photos, onClose, onAdd }: AddPhotosProps) {
  const selection = useSelection()
  const [busy, setBusy] = useState(false)
  const ids = useMemo(() => [...selection.selected], [selection.selected])
  const { clear } = selection
  useEffect(() => {
    if (!open) clear()
  }, [open, clear])

  async function add() {
    setBusy(true)
    try {
      await onAdd(ids)
      onClose()
    } catch {
      return
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} label={`Add to ${album}`} className="w-[min(96vw,1200px)]" dismissible={false}>
      <div className="flex items-center gap-3 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 className="truncate text-lg">Add to {album}</h2>
          <p className="text-[13px] text-muted">{ids.length ? `${ids.length} selected` : 'Select photos and videos'}</p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" onClick={add} disabled={!ids.length} loading={busy}>
            Add
          </Button>
        </div>
      </div>
      <div className="h-[75vh] overflow-y-auto px-6 py-6">
        <Timeline
          photos={photos}
          selected={selection.selected.size ? selection.selected : new Set([''])}
          onOpen={(photo) => selection.toggle(photo.item.id)}
          onToggle={selection.toggle}
          onSelectMany={selection.setMany}
        />
      </div>
    </Dialog>
  )
}
