import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { useLibrary } from '#/hooks/use-library'
import { useSelection } from '#/hooks/use-selection'
import { useUploads } from '#/hooks/use-uploads'
import { useVault } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import { buildMemories } from '#/lib/memories'
import type { DecryptedItem } from '#/lib/vault/decrypt'
import { downloadPhotos } from '#/lib/vault/save'
import { filterView, type View } from '#/lib/views'
import { ConfirmDialog } from '#/components/ui/confirm-dialog'
import { Notice } from '#/components/ui/notice'
import { Spinner } from '#/components/ui/spinner'
import { AppHeader } from './app-header'
import { DropOverlay } from './drop-overlay'
import { EmptyState } from './empty-state'
import { MemoriesRow } from './memories-row'
import { Nav } from './nav'
import { PhotoViewer } from './photo-viewer'
import { SelectionBar } from './selection-bar'
import { Sidebar } from './sidebar'
import { Timeline } from './timeline'
import { UploadPanel } from './upload-panel'

type ViewerState = { ids: string[]; index: number }

const VIEW_TITLES: Record<View, string | null> = { photos: null, favorites: 'Favorites', videos: 'Videos' }

export function PhotosApp({ masterKey, view }: { masterKey: CryptoKey; view: View }) {
  const { lock, remembered } = useVault()
  const library = useLibrary(masterKey)
  const uploads = useUploads(masterKey, library.add)
  const selection = useSelection()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const [viewer, setViewer] = useState<ViewerState | null>(null)
  const [pendingDelete, setPendingDelete] = useState<DecryptedItem[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const byId = useMemo(() => new Map(library.photos.map((photo) => [photo.item.id, photo])), [library.photos])

  const visible = useMemo(() => {
    const inView = filterView(library.photos, view)
    return deferredQuery ? inView.filter((photo) => photo.meta.name.toLowerCase().includes(deferredQuery)) : inView
  }, [library.photos, view, deferredQuery])

  const memories = useMemo(
    () => (view === 'photos' && !deferredQuery ? buildMemories(library.photos) : []),
    [library.photos, view, deferredQuery],
  )

  const totalBytes = useMemo(() => library.photos.reduce((sum, photo) => sum + photo.meta.size, 0), [library.photos])

  const selectedPhotos = useMemo(
    () => library.photos.filter((photo) => selection.selected.has(photo.item.id)),
    [library.photos, selection.selected],
  )

  const viewerPhotos = useMemo(
    () => (viewer ? viewer.ids.map((id) => byId.get(id)).filter((photo): photo is DecryptedItem => Boolean(photo)) : []),
    [viewer, byId],
  )

  const openPhoto = useCallback(
    (photo: DecryptedItem) => setViewer({ ids: visible.map((entry) => entry.item.id), index: visible.indexOf(photo) }),
    [visible],
  )
  const openMemory = useCallback(
    (photos: DecryptedItem[]) => setViewer({ ids: photos.map((photo) => photo.item.id), index: 0 }),
    [],
  )

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
    } catch (err) {
      setActionError(errorMessage(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  const allFavorite = selectedPhotos.length > 0 && selectedPhotos.every((photo) => photo.flags.favorite)

  async function confirmDelete() {
    if (!pendingDelete) return
    const ids = pendingDelete.map((photo) => photo.item.id)
    await library.remove(ids)
    selection.setMany(ids, false)
    setViewer((current) => {
      if (!current) return null
      const gone = new Set(ids)
      const remaining = current.ids.filter((id) => !gone.has(id))
      return remaining.length ? { ids: remaining, index: Math.min(current.index, remaining.length - 1) } : null
    })
  }

  const title = VIEW_TITLES[view]

  return (
    <div className="flex h-dvh flex-col bg-surface">
      {selection.active ? (
        <SelectionBar
          count={selection.selected.size}
          busy={busy}
          allFavorite={allFavorite}
          onClear={selection.clear}
          onFavorite={() =>
            run(async () => {
              for (const photo of selectedPhotos) await library.setFavorite(photo, !allFavorite)
            }, 'Could not update favorites')
          }
          onDownload={() => run(() => downloadPhotos(selectedPhotos), 'Download failed')}
          onDelete={() => setPendingDelete(selectedPhotos)}
        />
      ) : (
        <AppHeader query={query} onQuery={setQuery} onFiles={uploads.add} onLock={lock} remembered={remembered} />
      )}

      <div className="lg:hidden">
        <Nav view={view} layout="horizontal" />
      </div>

      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} count={library.photos.length} bytes={totalBytes} remembered={remembered} />
        <main className="mx-2 mb-2 min-w-0 flex-1 overflow-y-auto rounded-[28px] bg-panel px-4 pt-6 pb-24 sm:px-6 lg:mr-4 lg:mb-4 lg:ml-0">
          <div className="grid gap-3 empty:hidden">
            {library.error ? <Notice tone="danger">{library.error}</Notice> : null}
            {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
            {library.failed ? (
              <Notice tone="warning">
                {library.failed} {library.failed === 1 ? 'item' : 'items'} could not be decrypted with this vault key.
              </Notice>
            ) : null}
          </div>

          {title ? <h1 className="mb-6 text-[28px] font-normal">{title}</h1> : null}

          <MemoriesRow memories={memories} onOpen={openMemory} />

          {visible.length ? (
            <Timeline
              photos={visible}
              selected={selection.selected}
              onOpen={openPhoto}
              onToggle={selection.toggle}
              onSelectMany={selection.setMany}
            />
          ) : library.loading ? null : (
            <EmptyState view={view} searching={deferredQuery.length > 0} />
          )}

          {library.loading ? (
            <div className="flex h-16 items-center justify-center gap-2 text-[13px] text-muted">
              <Spinner className="size-4" />
              Decrypting your library
            </div>
          ) : null}
        </main>
      </div>

      {viewer && viewerPhotos.length ? (
        <PhotoViewer
          photos={viewerPhotos}
          index={Math.min(viewer.index, viewerPhotos.length - 1)}
          onIndex={(index) => setViewer((current) => (current ? { ...current, index } : current))}
          onClose={() => setViewer(null)}
          onDelete={(photo) => setPendingDelete([photo])}
          onFavorite={library.setFavorite}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete && pendingDelete.length > 1 ? `Delete ${pendingDelete.length} items?` : 'Delete this item?'}
        description="The encrypted files are removed from Sanity. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />

      <UploadPanel tasks={uploads.tasks} onClear={uploads.clearFinished} />
      <DropOverlay onFiles={uploads.add} />
    </div>
  )
}
