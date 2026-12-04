import { Cloud, ShieldCheck } from 'lucide-react'
import { formatBytes } from '#/lib/format'
import type { View } from '#/lib/views'
import { Nav } from './nav'

type SidebarProps = { view: View; count: number; bytes: number; remembered: boolean }

export function Sidebar({ view, count, bytes, remembered }: SidebarProps) {
  return (
    <aside className="hidden w-[272px] shrink-0 flex-col overflow-y-auto pr-4 pb-4 pl-3 lg:flex">
      <Nav view={view} layout="vertical" />
      <div className="mx-6 my-4 border-t border-line" />
      <div className="grid gap-2 px-6 text-sm">
        <p className="flex items-center gap-5 font-medium text-ink">
          <Cloud className="size-5 text-muted" />
          Storage
        </p>
        <p className="pl-10 text-[13px] text-muted">
          {formatBytes(bytes)} in {count} {count === 1 ? 'item' : 'items'}
        </p>
      </div>
      <p className="mt-auto flex items-start gap-3 px-6 pt-6 text-[12px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        <span>
          End-to-end encrypted. {remembered ? 'This device stays unlocked until you lock it.' : 'Locks after 15 minutes idle.'}
        </span>
      </p>
    </aside>
  )
}
