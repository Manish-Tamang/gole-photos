import { Link } from '@tanstack/react-router'
import { Icon, type IconName } from '#/components/ui/icon'
import { cn } from '#/lib/cn'
import type { View } from '#/lib/views'

const items: Array<{ view: View; label: string; icon: IconName; activeIcon: IconName; also?: View[] }> = [
  { view: 'photos', label: 'Photos', icon: 'image', activeIcon: 'image_fill' },
  { view: 'favorites', label: 'Favorites', icon: 'star', activeIcon: 'star_fill' },
  { view: 'videos', label: 'Videos', icon: 'movie', activeIcon: 'movie_fill' },
  { view: 'albums', label: 'Albums', icon: 'photo_album', activeIcon: 'photo_album_fill', also: ['album'] },
  { view: 'recent', label: 'Recently added', icon: 'history', activeIcon: 'history_fill' },
  { view: 'screenshots', label: 'Screenshots', icon: 'photo_library', activeIcon: 'photo_library_fill' },
  { view: 'archive', label: 'Archive', icon: 'archive', activeIcon: 'archive_fill' },
  { view: 'bin', label: 'Bin', icon: 'delete', activeIcon: 'delete_fill' },
]

export function Nav({ view, layout }: { view: View; layout: 'vertical' | 'horizontal' }) {
  return (
    <nav className={layout === 'vertical' ? 'grid gap-0.5' : 'flex gap-2 overflow-x-auto px-4 pb-3'}>
      {items.map(({ view: target, label, icon, activeIcon, also }) => {
        const active = target === view || Boolean(also?.includes(view))
        return (
          <Link
            key={target}
            to="/"
            search={target === 'photos' ? {} : { view: target }}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-5 rounded-full text-sm font-medium transition-colors',
              layout === 'vertical' ? 'h-12 pr-6 pl-6' : 'h-9 border border-line px-4',
              active ? 'bg-brand-soft text-on-brand-soft' : 'text-ink hover:bg-hover',
              layout === 'horizontal' && active && 'border-transparent',
            )}
          >
            <Icon name={active ? activeIcon : icon} className={cn('size-6', layout === 'horizontal' && 'hidden')} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
