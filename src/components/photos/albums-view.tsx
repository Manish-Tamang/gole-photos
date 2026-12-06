import { Link } from '@tanstack/react-router'
import { Icon } from '#/components/ui/icon'
import type { AlbumSummary } from '#/lib/views'
import { AlbumCover } from './album-dialogs'

export function AlbumsView({ albums, onNew }: { albums: AlbumSummary[]; onNew: () => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-4 gap-y-6">
      <button type="button" onClick={onNew} className="group text-left">
        <span className="grid aspect-square place-items-center rounded-2xl border-2 border-dashed border-line text-brand transition-colors group-hover:bg-hover">
          <Icon name="add" className="size-10" />
        </span>
        <span className="mt-2 block text-sm font-medium">New album</span>
      </button>
      {albums.map((album) => (
        <Link key={album.name} to="/" search={{ view: 'album', album: album.name }} className="group">
          <span className="block aspect-square overflow-hidden rounded-2xl bg-band">
            <AlbumCover photo={album.cover} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          </span>
          <span className="mt-2 block truncate text-sm font-medium">{album.name}</span>
          <span className="block text-[13px] text-muted">
            {album.count} {album.count === 1 ? 'item' : 'items'}
          </span>
        </Link>
      ))}
    </div>
  )
}
