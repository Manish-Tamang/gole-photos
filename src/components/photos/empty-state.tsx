import { Icon, type IconName } from '#/components/ui/icon'
import type { View } from '#/lib/views'

const copy: Record<View | 'search', { icon: IconName; title: string; body: string }> = {
  photos: {
    icon: 'add_photo_alternate',
    title: 'Ready for your photos and videos',
    body: 'Drag photos, videos or a folder anywhere on this page, or use the + button. Everything is encrypted before it leaves this tab.',
  },
  favorites: {
    icon: 'star',
    title: 'No favorites yet',
    body: 'Star photos and videos in the viewer or from a selection to find them here.',
  },
  videos: {
    icon: 'play_circle',
    title: 'No videos yet',
    body: 'Videos you back up show up here, newest first by the date they were recorded.',
  },
  search: {
    icon: 'search',
    title: 'No matches',
    body: 'Search looks at file names. They are decrypted in this browser, so nothing is searched on a server.',
  },
}

export function EmptyState({ view, searching }: { view: View; searching: boolean }) {
  const { icon, title, body } = copy[searching ? 'search' : view]
  return (
    <div className="grid place-items-center gap-3 py-28 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-brand-soft text-on-brand-soft">
        <Icon name={icon} className="size-8" />
      </span>
      <h2 className="text-xl">{title}</h2>
      <p className="max-w-sm text-sm text-muted">{body}</p>
    </div>
  )
}
