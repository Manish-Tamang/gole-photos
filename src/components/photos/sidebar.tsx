import { Icon } from '#/components/ui/icon'
import { Progress } from '#/components/ui/progress'
import { formatBytes } from '#/lib/format'
import type { View } from '#/lib/views'
import { Nav } from './nav'

const quota = { bytes: 100e9, label: '100 GB' }

type SidebarProps = { view: View; count: number; bytes: number; remembered: boolean }

export function Sidebar({ view, count, bytes, remembered }: SidebarProps) {
  return (
    <aside className="hidden w-[272px] shrink-0 flex-col overflow-y-auto pr-4 pb-4 pl-3 lg:flex">
      <Nav view={view} layout="vertical" />
      <div className="mx-6 my-4 border-t border-line" />
      <div className="grid gap-2 px-6 text-sm">
        <p className="flex items-center gap-5 font-medium text-ink">
          <Icon name="cloud" className="size-5 text-muted" />
          Storage
        </p>
        <div className="grid gap-2 pl-10">
          <Progress value={bytes / quota.bytes} tone={bytes > quota.bytes * 0.9 ? 'danger' : 'brand'} />
          <p className="text-[13px] text-muted">
            {formatBytes(bytes)} of {quota.label} used · {count} {count === 1 ? 'item' : 'items'}
          </p>
        </div>
      </div>
      <p className="mt-auto flex items-start gap-3 px-6 pt-6 text-[12px] leading-relaxed text-muted">
        <Icon name="encrypted" className="mt-0.5 size-4 shrink-0 text-success" />
        <span>
          End-to-end encrypted. {remembered ? 'This device stays unlocked until you lock it.' : 'Locks after 15 minutes idle.'}
        </span>
      </p>
    </aside>
  )
}
