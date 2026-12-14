import { useEffect, useRef, useState } from 'react'
import { Icon } from '#/components/ui/icon'
import { useElementSize } from '#/hooks/use-element-size'
import { useThumbnail } from '#/hooks/use-thumbnail'
import { cn } from '#/lib/cn'
import { errorMessage, formatBytes, formatDate, formatDuration } from '#/lib/format'
import { capturedAt, decryptFile, isVideo, type DecryptedItem } from '#/lib/vault/decrypt'
import { cachedFull, loadFull, preloadFull, stopProgress } from '#/lib/vault/full-cache'
import { saveBlob } from '#/lib/vault/save'
import { openVideoStream, prepareStreaming, type VideoStream } from '#/lib/vault/stream'
import { dateFromName } from '#/lib/vault/dates'
import { albumsOf } from '#/lib/views'
import { Menu } from '#/components/ui/menu'
import { IconButton } from '#/components/ui/icon-button'
import { VideoPlayer } from './video-player'

export type ViewerActions = {
  inBin: boolean
  inAlbum: boolean
  onFavorite: (photo: DecryptedItem, favorite: boolean) => void
  onBin: (photo: DecryptedItem) => void
  onRestore: (photo: DecryptedItem) => void
  onDeleteForever: (photo: DecryptedItem) => void
  onArchive: (photo: DecryptedItem, archived: boolean) => void
  onAddToAlbum: (photo: DecryptedItem) => void
  onRemoveFromAlbum: (photo: DecryptedItem) => void
}

type PhotoViewerProps = {
  photos: DecryptedItem[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
  actions: ViewerActions
}

export function PhotoViewer({ photos, index, onIndex, onClose, actions }: PhotoViewerProps) {
  const photo = photos[index]
  const [showInfo, setShowInfo] = useState(false)
  const hasPrev = index > 0
  const hasNext = index < photos.length - 1

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft' && hasPrev) onIndex(index - 1)
      if (event.key === 'ArrowRight' && hasNext) onIndex(index + 1)
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [index, hasPrev, hasNext, onIndex, onClose])

  useEffect(() => {
    prepareStreaming()
  }, [])

  useEffect(() => {
    preloadFull(photos[index + 1])
    preloadFull(photos[index - 1])
  }, [photos, index])

  if (!photo) return null
  const favorite = photo.flags.favorite
  const archived = photo.flags.archived === true

  return (
    <div role="dialog" aria-modal="true" aria-label={photo.meta.name} className="fixed inset-0 z-40 flex bg-black text-white">
      <div className="group/stage relative min-w-0 flex-1">
        <Stage key={photo.item.id} photo={photo} />
        <div className="absolute inset-x-0 top-0 flex items-center gap-1 bg-linear-to-b from-scrim/70 to-transparent p-2 pb-8">
          <IconButton label="Back" tone="overlay" onClick={onClose}>
            <Icon name="arrow_back" className="size-6" />
          </IconButton>
          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Info" tone="overlay" onClick={() => setShowInfo((value) => !value)} aria-pressed={showInfo}>
              <Icon name="info" className="size-5" />
            </IconButton>
            {actions.inBin ? (
              <>
                <IconButton label="Restore" tone="overlay" onClick={() => actions.onRestore(photo)}>
                  <Icon name="restore_from_trash" className="size-5" />
                </IconButton>
                <IconButton label="Delete forever" tone="overlay" onClick={() => actions.onDeleteForever(photo)}>
                  <Icon name="delete_forever" className="size-5" />
                </IconButton>
              </>
            ) : (
              <>
                <IconButton
                  label={favorite ? 'Remove from favorites' : 'Add to favorites'}
                  tone="overlay"
                  aria-pressed={favorite}
                  onClick={() => actions.onFavorite(photo, !favorite)}
                >
                  <Icon name={favorite ? 'star_fill' : 'star'} className="size-5" />
                </IconButton>
                <DownloadButton photo={photo} />
                <IconButton label="Move to bin" tone="overlay" onClick={() => actions.onBin(photo)}>
                  <Icon name="delete" className="size-5" />
                </IconButton>
                <Menu
                  trigger={({ toggle }) => (
                    <IconButton label="More" tone="overlay" onClick={toggle}>
                      <Icon name="more_vert" className="size-5" />
                    </IconButton>
                  )}
                  items={[
                    { label: 'Add to album', icon: <Icon name="photo_album" className="size-5" />, onSelect: () => actions.onAddToAlbum(photo) },
                    {
                      label: archived ? 'Unarchive' : 'Archive',
                      icon: <Icon name={archived ? 'unarchive' : 'archive'} className="size-5" />,
                      onSelect: () => actions.onArchive(photo, !archived),
                    },
                    ...(actions.inAlbum
                      ? [{ label: 'Remove from album', icon: <Icon name="close" className="size-5" />, onSelect: () => actions.onRemoveFromAlbum(photo) }]
                      : []),
                  ]}
                />
              </>
            )}
          </div>
        </div>
        {hasPrev ? (
          <IconButton
            label="Previous"
            tone="overlay"
            className="absolute top-1/2 left-3 size-12 -translate-y-1/2 bg-scrim/40 opacity-0 transition-opacity group-hover/stage:opacity-100 focus-visible:opacity-100"
            onClick={() => onIndex(index - 1)}
          >
            <Icon name="chevron_left" className="size-7" />
          </IconButton>
        ) : null}
        {hasNext ? (
          <IconButton
            label="Next"
            tone="overlay"
            className="absolute top-1/2 right-3 size-12 -translate-y-1/2 bg-scrim/40 opacity-0 transition-opacity group-hover/stage:opacity-100 focus-visible:opacity-100"
            onClick={() => onIndex(index + 1)}
          >
            <Icon name="chevron_right" className="size-7" />
          </IconButton>
        ) : null}
      </div>
      {showInfo ? <InfoPanel photo={photo} onClose={() => setShowInfo(false)} /> : null}
    </div>
  )
}

function fit(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / width, maxHeight / height)
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) }
}

function Stage({ photo }: { photo: DecryptedItem }) {
  const ref = useRef<HTMLDivElement>(null)
  const container = useElementSize(ref)
  const thumbnail = useThumbnail(photo, true)
  const video = isVideo(photo)
  const id = photo.item.id
  const [url, setUrl] = useState<string | null>(() => (video ? null : cachedFull(id)))
  const [shown, setShown] = useState(false)
  const current = useRef(photo)
  current.current = photo
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [streamFailed, setStreamFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [resumeAt, setResumeAt] = useState(0)
  const { width, height } = photo.meta

  useEffect(() => {
    if (video) {
      const controller = new AbortController()
      let next: string | null = null
      let stream: VideoStream | null = null
      const decryptWhole = () =>
        decryptFile(current.current, (done, total) => setProgress(done / total), controller.signal)
          .then((blob) => {
            if (controller.signal.aborted) return
            next = URL.createObjectURL(blob)
            setUrl(next)
          })
          .catch((err) => !controller.signal.aborted && setError(errorMessage(err, 'Could not decrypt this file')))
      if (streamFailed) {
        void decryptWhole()
      } else {
        void openVideoStream(current.current).then((opened) => {
          if (controller.signal.aborted) return opened?.close()
          if (!opened) return decryptWhole()
          stream = opened
          setStreaming(true)
          setUrl(opened.url)
        })
      }
      return () => {
        controller.abort()
        stream?.close()
        if (next) URL.revokeObjectURL(next)
      }
    }
    let active = true
    const onProgress = (value: number) => active && setProgress(value)
    loadFull(current.current, onProgress)
      .then((result) => active && setUrl(result))
      .catch((err) => active && setError(errorMessage(err, 'Could not decrypt this file')))
    return () => {
      active = false
      stopProgress(id, onProgress)
    }
  }, [id, video, streamFailed, attempt])

  useEffect(() => {
    if (url) return
    const timer = window.setTimeout(() => setSlow(true), 600)
    return () => window.clearTimeout(timer)
  }, [url])

  const box =
    width && height && container.width && container.height
      ? fit(width, height, container.width, container.height)
      : undefined
  const mediaClass = cn('absolute object-contain', !box && 'max-h-full max-w-full')

  return (
    <div ref={ref} className="absolute inset-0 flex items-center justify-center overflow-hidden">
      {thumbnail && (video || !(shown && url)) ? (
        <img src={thumbnail} alt="" aria-hidden style={box} className={mediaClass} draggable={false} />
      ) : null}
      {video && url ? (
        <div className="relative" style={box ?? { width: '100%', height: '100%' }}>
          <VideoPlayer
            src={url}
            poster={thumbnail}
            box={box}
            startTime={resumeAt || undefined}
            onError={(time) => {
              if (streaming && !streamFailed) {
                setStreaming(false)
                setUrl(null)
                if (time > 0 || attempt < 1) {
                  if (time > 0) setResumeAt(time)
                  if (attempt < 3) {
                    setAttempt((value) => value + 1)
                    return
                  }
                }
                setStreamFailed(true)
                return
              }
              setError('This browser cannot play this video format. Download it to watch.')
            }}
          />
        </div>
      ) : url ? (
        <img
          src={url}
          alt={photo.meta.name}
          style={box}
          onLoad={() => setShown(true)}
          className={cn(mediaClass, 'transition-opacity duration-200 ease-out', shown ? 'opacity-100' : 'opacity-0')}
          draggable={false}
        />
      ) : null}
      {error ? (
        <div className="absolute bottom-8 left-1/2 w-60 -translate-x-1/2 rounded-xl bg-scrim/60 px-4 py-3 text-center text-[13px] text-white/90">
          {error}
        </div>
      ) : !url && slow ? (
        <LoadingRing progress={progress} />
      ) : null}
    </div>
  )
}

function LoadingRing({ progress }: { progress: number }) {
  const radius = 11
  const length = 2 * Math.PI * radius
  const value = Math.min(1, Math.max(0, progress))
  return (
    <div
      role="progressbar"
      aria-label="Loading"
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="absolute bottom-10 left-1/2 grid size-10 -translate-x-1/2 animate-fade place-items-center rounded-full bg-scrim/55"
    >
      <svg viewBox="0 0 28 28" className={cn('size-7 -rotate-90', value === 0 && 'animate-spin')}>
        <circle cx="14" cy="14" r={radius} fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={2.5} />
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={value === 0 ? length * 0.7 : length * (1 - value)}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
    </div>
  )
}

function DownloadButton({ photo }: { photo: DecryptedItem }) {
  const [busy, setBusy] = useState(false)
  return (
    <IconButton
      label="Download"
      tone="overlay"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          saveBlob(await decryptFile(photo), photo.meta.name)
        } finally {
          setBusy(false)
        }
      }}
    >
      <Icon name="download" className="size-5" />
    </IconButton>
  )
}

function InfoPanel({ photo, onClose }: { photo: DecryptedItem; onClose: () => void }) {
  const { meta, item } = photo
  const source = meta.takenAt ? null : dateFromName(meta.name) !== null ? 'from the file name' : 'from the file'
  const rows: Array<[string, string]> = [
    [meta.takenAt ? 'Taken' : 'Date', `${formatDate(capturedAt(photo))}${source ? ` (${source})` : ''}`],
    ['Name', meta.name],
  ]
  if (meta.width && meta.height) {
    const megapixels = isVideo(photo) ? '' : ` · ${((meta.width * meta.height) / 1e6).toFixed(1)} MP`
    rows.push(['Dimensions', `${meta.width} × ${meta.height}${megapixels}`])
  }
  if (meta.duration) rows.push(['Length', formatDuration(meta.duration)])
  rows.push(['Size', formatBytes(meta.size)], ['Type', meta.type], ['Backed up', formatDate(item.createdAt)])
  const albums = albumsOf(photo)
  if (albums.length) rows.push(['Albums', albums.join(', ')])
  if (photo.flags.archived === true) rows.push(['Archived', 'Hidden from Photos'])
  if (typeof photo.flags.trashedAt === 'number') rows.push(['In bin since', formatDate(photo.flags.trashedAt)])

  return (
    <aside className="w-[360px] shrink-0 overflow-y-auto bg-panel p-6 text-ink max-md:absolute max-md:inset-0 max-md:w-full">
      <div className="flex items-center gap-2">
        <IconButton label="Close info" onClick={onClose}>
          <Icon name="close" className="size-5" />
        </IconButton>
        <h2 className="text-lg">Info</h2>
      </div>
      <dl className="mt-6 grid gap-5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[13px] text-muted">{label}</dt>
            <dd className="mt-0.5 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 text-[13px] text-muted">
        Stored as {item.chunks.length} encrypted {item.chunks.length === 1 ? 'chunk' : 'chunks'}. Only this browser can
        read these details.
      </p>
    </aside>
  )
}
