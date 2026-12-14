import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useLibrary } from '#/hooks/use-library'
import { useSelection } from '#/hooks/use-selection'
import { useUploads } from '#/hooks/use-uploads'
import { useVault } from '#/hooks/use-vault'
import { cn } from '#/lib/cn'
import { errorMessage, formatBytes, formatDate } from '#/lib/format'
import { buildMemories } from '#/lib/memories'
import type { VaultUser } from '#/lib/protocol'
import { isHidden, isVideo, type DecryptedItem } from '#/lib/vault/decrypt'
import { downloadPhotos } from '#/lib/vault/save'
import { albumsOf, filterView, listAlbums, storageOf, VIEW_INFO, type View } from '#/lib/views'
import { Button } from '#/components/ui/button'
import { ConfirmDialog } from '#/components/ui/confirm-dialog'
import { Icon } from '#/components/ui/icon'
import { IconButton } from '#/components/ui/icon-button'
import { Menu } from '#/components/ui/menu'
import { Notice } from '#/components/ui/notice'
import { Spinner } from '#/components/ui/spinner'
import { Splash } from '#/components/layout/splash'
import { AddPhotosDialog, AlbumNameDialog, AlbumPickerDialog } from './album-dialogs'
import { AlbumsView } from './albums-view'
import { AppHeader } from './app-header'
import { DateScrubber } from './date-scrubber'
import { DropOverlay } from './drop-overlay'
import { EmptyState } from './empty-state'
import { MemoriesRow } from './memories-row'
import { Nav } from './nav'
import { PhotoViewer, type ViewerActions } from './photo-viewer'
import { SelectionBar } from './selection-bar'
import { Sidebar } from './sidebar'
import { StorageView } from './storage-view'
import { Timeline } from './timeline'
import { UploadPanel } from './upload-panel'

type ViewerState = { ids: string[]; index: number }

type Confirm = { kind: 'bin'; photos: DecryptedItem[] } | { kind: 'forever'; photos: DecryptedItem[] } | { kind: 'empty' } | { kind: 'album' }

type AlbumDialog = { kind: 'pick'; ids: string[] } | { kind: 'new' } | { kind: 'rename' } | { kind: 'add' }

const sizeBadge = (photo: DecryptedItem) => formatBytes(photo.meta.size)
const binBadge = (photo: DecryptedItem) =>
  typeof photo.flags.trashedAt === 'number' ? `Deleted ${formatDate(photo.flags.trashedAt).split(',')[0]}` : null

type PhotosAppProps = { masterKey: CryptoKey; user: VaultUser; view: View; album?: string }

export function PhotosApp({ masterKey, user, view, album }: PhotosAppProps) {
  const { signOut } = useVault()
  const navigate = useNavigate()
  const library = useLibrary(masterKey)
  const knownFiles = useRef<ReadonlySet<string>>(new Set())
  knownFiles.current = useMemo(
    () => new Set(library.photos.map((photo) => `${photo.meta.name}|${photo.meta.size}`)),
    [library.photos],
  )
  const uploads = useUploads(masterKey, library.add, useCallback(() => knownFiles.current, []))
  const selection = useSelection()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const [viewer, setViewer] = useState<ViewerState | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [albumDialog, setAlbumDialog] = useState<AlbumDialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const { clear } = selection

  useEffect(() => {
    clear()
    setViewer(null)
  }, [view, album, clear])

  const inView = useMemo(() => filterView(library.photos, view, album), [library.photos, view, album])
  const visible = useMemo(
    () => (deferredQuery ? inView.filter((photo) => photo.meta.name.toLowerCase().includes(deferredQuery)) : inView),
    [inView, deferredQuery],
  )
  const visibleIds = useMemo(() => new Set(visible.map((photo) => photo.item.id)), [visible])
  const byId = useMemo(() => new Map(library.photos.map((photo) => [photo.item.id, photo])), [library.photos])
  const albums = useMemo(() => listAlbums(library.photos), [library.photos])
  const storage = useMemo(() => storageOf(library.photos), [library.photos])

  const memories = useMemo(
    () => (view === 'photos' && !deferredQuery ? buildMemories(library.photos.filter((photo) => !isHidden(photo))) : []),
    [library.photos, view, deferredQuery],
  )

  const selectedPhotos = useMemo(() => visible.filter((photo) => selection.selected.has(photo.item.id)), [visible, selection.selected])
  const selectedIds = useMemo(() => selectedPhotos.map((photo) => photo.item.id), [selectedPhotos])

  const viewerPhotos = useMemo(
    () =>
      viewer
        ? viewer.ids
            .filter((id) => visibleIds.has(id))
            .map((id) => byId.get(id))
            .filter((photo): photo is DecryptedItem => Boolean(photo))
        : [],
    [viewer, byId, visibleIds],
  )

  const openPhoto = useCallback(
    (photo: DecryptedItem) => setViewer({ ids: visible.map((entry) => entry.item.id), index: visible.indexOf(photo) }),
    [visible],
  )
  const openMemory = useCallback(
    (photos: DecryptedItem[]) => setViewer({ ids: photos.map((photo) => photo.item.id), index: 0 }),
    [],
  )

  async function run(action: () => Promise<void>, fallback: string, done?: () => void) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      done?.()
    } catch (err) {
      setActionError(errorMessage(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  const finish = () => selection.clear()

  async function deleteForever(photos: DecryptedItem[]) {
    const ids = photos.map((photo) => photo.item.id)
    await library.remove(ids)
    selection.setMany(ids, false)
  }

  const allFavorite = selectedPhotos.length > 0 && selectedPhotos.every((photo) => photo.flags.favorite)
  const allArchived = selectedPhotos.length > 0 && selectedPhotos.every((photo) => photo.flags.archived === true)
  const info = VIEW_INFO[view]
  const title = view === 'album' ? album ?? 'Album' : info.title
  const albumMissing = view === 'album' && album !== undefined && !library.loading && !albums.some((entry) => entry.name === album)

  const viewerActions: ViewerActions = {
    inBin: view === 'bin',
    inAlbum: view === 'album',
    onFavorite: (photo, favorite) => void run(() => library.setFavorite([photo.item.id], favorite), 'Could not update favorites'),
    onBin: (photo) => setConfirm({ kind: 'bin', photos: [photo] }),
    onRestore: (photo) => void run(() => library.restore([photo.item.id]), 'Could not restore'),
    onDeleteForever: (photo) => setConfirm({ kind: 'forever', photos: [photo] }),
    onArchive: (photo, archived) => void run(() => library.setArchived([photo.item.id], archived), 'Could not update archive'),
    onAddToAlbum: (photo) => setAlbumDialog({ kind: 'pick', ids: [photo.item.id] }),
    onRemoveFromAlbum: (photo) => album && void run(() => library.removeFromAlbum([photo.item.id], album), 'Could not remove from album'),
  }

  const showGrid = view !== 'albums' && view !== 'storage'
  const scroller = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const scrubbing = showGrid && info.grouping !== 'none' && visible.length > 0
  const [scrubberShown, setScrubberShown] = useState(false)

  if (library.loading && library.photos.length === 0 && !library.error) return <Splash />

  return (
    <div className="flex h-dvh flex-col bg-surface">
      {selection.active ? (
        <SelectionBar
          count={selectedPhotos.length}
          busy={busy}
          inBin={view === 'bin'}
          inAlbum={view === 'album'}
          allFavorite={allFavorite}
          allArchived={allArchived}
          onClear={selection.clear}
          onFavorite={() => run(() => library.setFavorite(selectedIds, !allFavorite), 'Could not update favorites')}
          onAddToAlbum={() => setAlbumDialog({ kind: 'pick', ids: selectedIds })}
          onDownload={() => run(() => downloadPhotos(selectedPhotos), 'Download failed')}
          onArchive={() => run(() => library.setArchived(selectedIds, !allArchived), 'Could not update archive', finish)}
          onRemoveFromAlbum={() => album && run(() => library.removeFromAlbum(selectedIds, album), 'Could not remove from album', finish)}
          onBin={() => setConfirm({ kind: 'bin', photos: selectedPhotos })}
          onRestore={() => run(() => library.restore(selectedIds), 'Could not restore', finish)}
          onDeleteForever={() => setConfirm({ kind: 'forever', photos: selectedPhotos })}
        />
      ) : (
        <AppHeader user={user} query={query} onQuery={setQuery} onFiles={uploads.add} onSignOut={signOut} />
      )}

      <div className="lg:hidden">
        <Nav view={view} layout="horizontal" />
      </div>

      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} count={library.photos.length} storage={storage} />
        <div className="relative mx-2 mb-2 flex min-w-0 flex-1 lg:mr-4 lg:mb-4 lg:ml-0">
          <main
            id="library"
            ref={scroller}
            className={cn(
              'min-w-0 flex-1 overflow-y-auto rounded-[28px] bg-panel px-4 pt-6 pb-24 sm:px-6',
              scrubbing && scrubberShown && 'no-scrollbar pr-10 sm:pr-10',
            )}
          >
            <div ref={content}>
              <div className="grid gap-3 empty:hidden">
                {library.error ? <Notice tone="danger">{library.error}</Notice> : null}
                {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
                {library.failed ? (
                  <Notice tone="warning">
                    {library.failed} {library.failed === 1 ? 'item' : 'items'} could not be decrypted with this vault key.
                  </Notice>
                ) : null}
              </div>

              {title ? (
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  {view === 'album' ? (
                    <IconButton label="All albums" onClick={() => navigate({ to: '/', search: { view: 'albums' } })}>
                      <Icon name="arrow_back" className="size-5" />
                    </IconButton>
                  ) : null}
                  <div className="min-w-0">
                    <h1 className="truncate text-[28px] font-normal">{title}</h1>
                    {showGrid && inView.length ? (
                      <p className="text-[13px] text-muted">
                        {inView.length} {inView.length === 1 ? 'item' : 'items'}
                      </p>
                    ) : null}
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    {view === 'album' && album ? (
                      <Button variant="secondary" size="sm" onClick={() => setAlbumDialog({ kind: 'add' })}>
                        <Icon name="add" className="size-4" />
                        Add photos
                      </Button>
                    ) : null}
                    {view === 'album' && album && !albumMissing ? (
                      <>
                        <Menu
                          trigger={({ toggle }) => (
                            <IconButton label="Album options" onClick={toggle}>
                              <Icon name="more_vert" className="size-5" />
                            </IconButton>
                          )}
                          items={[
                            { label: 'Rename album', icon: <Icon name="edit" className="size-5" />, onSelect: () => setAlbumDialog({ kind: 'rename' }) },
                            { label: 'Delete album', icon: <Icon name="delete" className="size-5" />, onSelect: () => setConfirm({ kind: 'album' }) },
                          ]}
                        />
                      </>
                    ) : null}
                    {view === 'albums' ? (
                      <Button size="sm" onClick={() => setAlbumDialog({ kind: 'new' })}>
                        <Icon name="add" className="size-4" />
                        New album
                      </Button>
                    ) : null}
                    {view === 'bin' && inView.length ? (
                      <Button variant="secondary" size="sm" onClick={() => setConfirm({ kind: 'empty' })}>
                        Empty bin
                      </Button>
                    ) : null}
                    {view === 'largest' || view === 'smallest' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate({ to: '/', search: { view: view === 'largest' ? 'smallest' : 'largest' } })}
                      >
                        {view === 'largest' ? 'Smallest first' : 'Largest first'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {view === 'bin' && inView.length ? (
                <p className="mb-6 text-sm text-muted">Items stay in the bin until you restore them or delete them forever. They still use storage.</p>
              ) : null}
              {view === 'archive' && inView.length ? (
                <p className="mb-6 text-sm text-muted">Archived items are hidden from Photos but stay in albums and search.</p>
              ) : null}

              <MemoriesRow memories={memories} onOpen={openMemory} />

              {view === 'albums' ? (
                <AlbumsView albums={albums} onNew={() => setAlbumDialog({ kind: 'new' })} />
              ) : view === 'storage' ? (
                <StorageView
                  storage={storage}
                  largest={filterView(library.photos, 'largest')[0]?.meta.size ?? null}
                  videos={summarize(filterView(library.photos, 'videos'))}
                  screenshots={summarize(filterView(library.photos, 'screenshots'))}
                />
              ) : visible.length ? (
                <Timeline
                  photos={visible}
                  selected={selection.selected}
                  onOpen={openPhoto}
                  onToggle={selection.toggle}
                  onSelectMany={selection.setMany}
                  grouping={info.grouping}
                  badge={view === 'largest' || view === 'smallest' ? sizeBadge : view === 'bin' ? binBadge : undefined}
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
            </div>
          </main>
          {scrubbing ? <DateScrubber key={`${view}:${album ?? ''}`} target={scroller} content={content} onEnabled={setScrubberShown} /> : null}
        </div>
      </div>

      {viewer && viewerPhotos.length ? (
        <PhotoViewer
          photos={viewerPhotos}
          index={Math.min(viewer.index, viewerPhotos.length - 1)}
          onIndex={(index) => setViewer((current) => (current ? { ...current, index } : current))}
          onClose={() => setViewer(null)}
          actions={viewerActions}
        />
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirmTitle(confirm)}
        description={
          confirm?.kind === 'bin'
            ? `${confirm.photos.length > 1 ? 'They stay' : 'It stays'} in the bin until you restore or delete ${confirm.photos.length > 1 ? 'them' : 'it'} forever.`
            : confirm?.kind === 'album'
              ? 'The album is removed. Its photos and videos stay in your library.'
              : 'The encrypted files are removed from Sanity. This cannot be undone.'
        }
        confirmLabel={
          confirm?.kind === 'bin' ? 'Move to bin' : confirm?.kind === 'album' ? 'Delete album' : confirm?.kind === 'empty' ? 'Empty bin' : 'Delete forever'
        }
        onConfirm={async () => {
          if (!confirm) return
          if (confirm.kind === 'bin') {
            const ids = confirm.photos.map((photo) => photo.item.id)
            try {
              await library.moveToBin(ids)
              setActionError(null)
              finish()
            } catch (err) {
              setActionError(errorMessage(err, 'Could not move to bin'))
              throw err
            }
          } else if (confirm.kind === 'album') {
            if (album) await library.deleteAlbum(album)
            await navigate({ to: '/', search: { view: 'albums' } })
          } else {
            await deleteForever(confirm.kind === 'empty' ? filterView(library.photos, 'bin') : confirm.photos)
          }
        }}
        onClose={() => setConfirm(null)}
      />

      <AlbumPickerDialog
        open={albumDialog?.kind === 'pick'}
        albums={albums}
        onClose={() => setAlbumDialog(null)}
        onPick={(name) => {
          const ids = albumDialog?.kind === 'pick' ? albumDialog.ids : []
          setAlbumDialog(null)
          void run(() => library.addToAlbum(ids, name), 'Could not add to album', finish)
        }}
      />
      <AlbumNameDialog
        open={albumDialog?.kind === 'new' || albumDialog?.kind === 'rename'}
        title={albumDialog?.kind === 'rename' ? 'Rename album' : 'New album'}
        initial={albumDialog?.kind === 'rename' ? album ?? '' : ''}
        taken={albums.map((entry) => entry.name)}
        onClose={() => setAlbumDialog(null)}
        onDone={(name) => {
          if (albumDialog?.kind === 'rename' && album) {
            setAlbumDialog(null)
            void run(
              () => library.renameAlbum(album, name),
              'Could not rename album',
              () => void navigate({ to: '/', search: { view: 'album', album: name } }),
            )
          } else {
            setAlbumDialog({ kind: 'add' })
            void navigate({ to: '/', search: { view: 'album', album: name } })
          }
        }}
      />
      {view === 'album' && album ? (
        <AddPhotosDialog
          open={albumDialog?.kind === 'add'}
          album={album}
          photos={library.photos.filter((photo) => !isHidden(photo) && !albumsOf(photo).includes(album))}
          onClose={() => setAlbumDialog(null)}
          onAdd={(ids) => library.addToAlbum(ids, album)}
        />
      ) : null}

      <UploadPanel tasks={uploads.tasks} onRetry={uploads.retryFailed} onClear={uploads.clearFinished} />
      <DropOverlay onFiles={uploads.add} />
    </div>
  )
}

function confirmTitle(confirm: Confirm | null) {
  if (!confirm) return ''
  if (confirm.kind === 'empty') return 'Empty the bin?'
  if (confirm.kind === 'album') return 'Delete this album?'
  const count = confirm.photos.length
  const one = confirm.photos[0] && isVideo(confirm.photos[0]) ? 'video' : 'photo'
  if (confirm.kind === 'bin') return count > 1 ? `Move ${count} items to the bin?` : `Move this ${one} to the bin?`
  return count > 1 ? `Delete ${count} items forever?` : 'Delete forever?'
}

function summarize(photos: DecryptedItem[]) {
  return { count: photos.length, bytes: photos.reduce((sum, photo) => sum + photo.meta.size, 0) }
}
