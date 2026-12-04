import { Link } from '@tanstack/react-router'
import { Image, PlayCircle, Star, type LucideIcon } from 'lucide-react'
import { cn } from '#/lib/cn'
import type { View } from '#/lib/views'

const items: Array<{ view: View; label: string; icon: LucideIcon }> = [
  { view: 'photos', label: 'Photos', icon: Image },
  { view: 'favorites', label: 'Favorites', icon: Star },
  { view: 'videos', label: 'Videos', icon: PlayCircle },
]

export function Nav({ view, layout }: { view: View; layout: 'vertical' | 'horizontal' }) {
  return (
    <nav className={layout === 'vertical' ? 'grid gap-0.5' : 'flex gap-2 overflow-x-auto px-4 pb-3'}>
      {items.map(({ view: target, label, icon: Icon }) => {
        const active = target === view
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
            <Icon className={cn('size-5', layout === 'horizontal' && 'hidden')} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
