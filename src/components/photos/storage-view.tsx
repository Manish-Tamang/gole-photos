import { Link } from '@tanstack/react-router'
import { Icon, type IconName } from '#/components/ui/icon'
import { cn } from '#/lib/cn'
import { formatBytes } from '#/lib/format'
import { QUOTA_BYTES, type StorageSummary, type View } from '#/lib/views'
import { STORAGE_COLORS, StorageBar } from './storage-bar'

type Row = { view: View; icon: IconName; title: string; detail: string }

type StorageViewProps = {
  storage: StorageSummary
  largest: number | null
  videos: { count: number; bytes: number }
  screenshots: { count: number; bytes: number }
}

export function StorageView({ storage, largest, videos, screenshots }: StorageViewProps) {
  const percent = (storage.total / QUOTA_BYTES) * 100
  const review: Row[] = [
    { view: 'largest', icon: 'download', title: 'Large photos and videos', detail: largest ? `Biggest is ${formatBytes(largest)}` : 'Largest first' },
    { view: 'smallest', icon: 'image', title: 'Small photos and videos', detail: 'Smallest first' },
    { view: 'videos', icon: 'movie', title: 'Videos', detail: `${videos.count} · ${formatBytes(videos.bytes)}` },
    { view: 'screenshots', icon: 'photo_library', title: 'Screenshots', detail: `${screenshots.count} · ${formatBytes(screenshots.bytes)}` },
  ]
  const more: Row[] = [
    { view: 'bin', icon: 'delete', title: 'Bin', detail: `${storage.binCount} items · ${formatBytes(storage.bin)}` },
    { view: 'archive', icon: 'archive', title: 'Archive', detail: `${storage.archiveCount} items` },
    { view: 'recent', icon: 'history', title: 'Recently added', detail: 'Newest uploads first' },
  ]
  return (
    <div className="grid max-w-3xl gap-6">
      <section className="rounded-3xl bg-band p-6">
        <p className="text-[32px] leading-tight">{formatBytes(storage.total)}</p>
        <p className="text-sm text-muted">
          of {formatBytes(QUOTA_BYTES)} on Sanity's free plan · {percent < 1 ? percent.toFixed(1) : Math.round(percent)}% used
        </p>
        <StorageBar storage={storage} className="mt-5 h-3" />
        <dl className="mt-5 grid gap-2 text-sm">
          {(
            [
              ['photos', 'Photos', storage.photos],
              ['videos', 'Videos', storage.videos],
              ['bin', 'Bin', storage.bin],
            ] as const
          ).map(([key, label, bytes]) => (
            <div key={key} className="flex items-center gap-3">
              <span className={cn('size-2.5 rounded-full', STORAGE_COLORS[key])} />
              <dt className="flex-1">{label}</dt>
              <dd className="text-muted tabular-nums">{formatBytes(bytes)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] text-muted">
          {formatBytes(Math.max(0, QUOTA_BYTES - storage.total))} left. Sizes are the original files; thumbnails add a little more.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-base font-medium">Review and free up space</h2>
        <Rows rows={review} />
      </section>
      <Rows rows={more} />
    </div>
  )
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="overflow-hidden rounded-3xl bg-band">
      {rows.map((row) => (
        <li key={row.view} className="border-b border-panel last:border-0">
          <Link to="/" search={{ view: row.view }} className="flex items-center gap-5 px-6 py-4 transition-colors hover:bg-hover">
            <Icon name={row.icon} className="size-5 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{row.title}</span>
              <span className="block text-[13px] text-muted">{row.detail}</span>
            </span>
            <Icon name="chevron_right" className="size-5 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
