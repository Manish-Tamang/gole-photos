import { Icon, type IconName } from '#/components/ui/icon'
import type { View } from '#/lib/views'

type Copy = { icon: IconName; title: string; body: string }

const fallback: Copy = { icon: 'image', title: 'Nothing here yet', body: 'Photos and videos show up here.' }

const copy: Partial<Record<View | 'search', Copy>> = {
  photos: {
    icon: 'add_photo_alternate',
    title: 'Ready for your photos and videos',
    body: 'Drag photos, videos or a folder anywhere on this page, or use the + button. Everything is encrypted before it leaves this tab.',
  },
  favorites: { icon: 'star', title: 'No favorites yet', body: 'Star photos and videos in the viewer or from a selection to find them here.' },
  videos: { icon: 'movie', title: 'No videos yet', body: 'Videos you back up show up here, newest first by the date they were recorded.' },
  recent: { icon: 'history', title: 'Nothing added yet', body: 'Your newest uploads show up here, whenever they were taken.' },
  screenshots: { icon: 'photo_library', title: 'No screenshots', body: 'Files with "screenshot" in the name show up here.' },
  album: { icon: 'photo_album', title: 'This album is empty', body: 'Use Add photos, or select photos anywhere and choose Add to album.' },
  archive: { icon: 'archive', title: 'Nothing archived', body: 'Archive photos to hide them from Photos without deleting them.' },
  bin: { icon: 'delete', title: 'Bin is empty', body: 'Items you delete wait here until you restore them or delete them forever.' },
  search: {
    icon: 'search',
    title: 'No matches',
    body: 'Search looks at file names. They are decrypted in this browser, so nothing is searched on a server.',
  },
}

export function EmptyState({ view, searching }: { view: View; searching: boolean }) {
  const { icon, title, body } = copy[searching ? 'search' : view] ?? fallback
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
