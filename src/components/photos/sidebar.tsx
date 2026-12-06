import { Link } from '@tanstack/react-router'
import { Icon } from '#/components/ui/icon'
import { cn } from '#/lib/cn'
import { formatBytes } from '#/lib/format'
import { QUOTA_BYTES, type StorageSummary, type View } from '#/lib/views'
import { Nav } from './nav'
import { StorageBar } from './storage-bar'

type SidebarProps = { view: View; count: number; storage: StorageSummary }

export function Sidebar({ view, count, storage }: SidebarProps) {
  const active = view === 'storage' || view === 'largest' || view === 'smallest'
  return (
    <aside className="hidden w-[272px] shrink-0 flex-col overflow-y-auto pr-4 pb-4 pl-3 lg:flex">
      <Nav view={view} layout="vertical" />
      <div className="mx-6 my-4 border-t border-line" />
      <Link
        to="/"
        search={{ view: 'storage' }}
        aria-current={active ? 'page' : undefined}
        className={cn('grid gap-2 rounded-3xl px-6 py-3 text-sm transition-colors', active ? 'bg-brand-soft' : 'hover:bg-hover')}
      >
        <span className="flex items-center gap-5 font-medium text-ink">
          <Icon name="cloud" className="size-5 text-muted" />
          Storage
        </span>
        <span className="grid gap-2 pl-10">
          <StorageBar storage={storage} className={storage.total > QUOTA_BYTES * 0.9 ? 'ring-1 ring-danger' : undefined} />
          <span className="text-[13px] text-muted">
            {formatBytes(storage.total)} of {formatBytes(QUOTA_BYTES)} used · {count} {count === 1 ? 'item' : 'items'}
          </span>
        </span>
      </Link>
      <p className="mt-auto flex items-start gap-3 px-6 pt-6 text-[12px] leading-relaxed text-muted">
        <Icon name="encrypted" className="mt-0.5 size-4 shrink-0 text-success" />
        <span>Encrypted before upload. The key is tied to your Google account.</span>
      </p>
    </aside>
  )
}
