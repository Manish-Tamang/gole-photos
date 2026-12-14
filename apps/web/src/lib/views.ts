import { capturedAt, isHidden, isTrashed, isVideo, type DecryptedItem } from '#/lib/vault/decrypt'

export const VIEWS = [
  'photos',
  'favorites',
  'videos',
  'recent',
  'screenshots',
  'albums',
  'album',
  'archive',
  'bin',
  'storage',
  'largest',
  'smallest',
] as const
export type View = (typeof VIEWS)[number]

export type Grouping = 'captured' | 'uploaded' | 'binned' | 'none'

export const VIEW_INFO: Record<View, { title: string | null; grouping: Grouping }> = {
  photos: { title: null, grouping: 'captured' },
  favorites: { title: 'Favorites', grouping: 'captured' },
  videos: { title: 'Videos', grouping: 'captured' },
  recent: { title: 'Recently added', grouping: 'uploaded' },
  screenshots: { title: 'Screenshots', grouping: 'captured' },
  albums: { title: 'Albums', grouping: 'none' },
  album: { title: null, grouping: 'captured' },
  archive: { title: 'Archive', grouping: 'captured' },
  bin: { title: 'Bin', grouping: 'binned' },
  storage: { title: 'Manage storage', grouping: 'none' },
  largest: { title: 'Largest first', grouping: 'none' },
  smallest: { title: 'Smallest first', grouping: 'none' },
}

export function parseView(value: unknown): View {
  return VIEWS.includes(value as View) ? (value as View) : 'photos'
}

export function cleanAlbumName(name: string): string {
  return name.trim().slice(0, 80)
}

export function albumsOf(photo: DecryptedItem): string[] {
  return Array.isArray(photo.flags.albums) ? photo.flags.albums.filter((name): name is string => typeof name === 'string') : []
}

export const isScreenshot = (photo: DecryptedItem) => photo.meta.name.toLowerCase().includes('screenshot')

export const uploadedAt = (photo: DecryptedItem) => Date.parse(photo.item.createdAt)

export function groupTime(photo: DecryptedItem, grouping: Grouping): number {
  if (grouping === 'uploaded') return uploadedAt(photo)
  if (grouping === 'binned' && typeof photo.flags.trashedAt === 'number') return photo.flags.trashedAt
  return capturedAt(photo)
}

export function filterView(photos: DecryptedItem[], view: View, album?: string): DecryptedItem[] {
  switch (view) {
    case 'favorites':
      return photos.filter((photo) => photo.flags.favorite && !isTrashed(photo))
    case 'videos':
      return photos.filter((photo) => isVideo(photo) && !isHidden(photo))
    case 'recent':
      return photos.filter((photo) => !isTrashed(photo)).sort((a, b) => uploadedAt(b) - uploadedAt(a))
    case 'screenshots':
      return photos.filter((photo) => isScreenshot(photo) && !isTrashed(photo))
    case 'album':
      return album ? photos.filter((photo) => !isTrashed(photo) && albumsOf(photo).includes(album)) : []
    case 'archive':
      return photos.filter((photo) => photo.flags.archived === true && !isTrashed(photo))
    case 'bin':
      return photos.filter(isTrashed).sort((a, b) => (b.flags.trashedAt ?? 0) - (a.flags.trashedAt ?? 0))
    case 'largest':
      return photos.filter((photo) => !isTrashed(photo)).sort((a, b) => b.meta.size - a.meta.size)
    case 'smallest':
      return photos.filter((photo) => !isTrashed(photo)).sort((a, b) => a.meta.size - b.meta.size)
    case 'albums':
    case 'storage':
      return []
    default:
      return photos.filter((photo) => !isHidden(photo))
  }
}

export type AlbumSummary = { name: string; count: number; cover: DecryptedItem }

export function listAlbums(photos: DecryptedItem[]): AlbumSummary[] {
  const albums = new Map<string, AlbumSummary>()
  for (const photo of photos) {
    if (isTrashed(photo)) continue
    for (const name of albumsOf(photo)) {
      const current = albums.get(name)
      if (current) current.count++
      else albums.set(name, { name, count: 1, cover: photo })
    }
  }
  return [...albums.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export type StorageSummary = { total: number; photos: number; videos: number; bin: number; binCount: number; archiveCount: number }

export const QUOTA_BYTES = 100e9

export function storageOf(photos: DecryptedItem[]): StorageSummary {
  const summary: StorageSummary = { total: 0, photos: 0, videos: 0, bin: 0, binCount: 0, archiveCount: 0 }
  for (const photo of photos) {
    const size = photo.meta.size
    summary.total += size
    if (isTrashed(photo)) {
      summary.bin += size
      summary.binCount++
    } else {
      if (isVideo(photo)) summary.videos += size
      else summary.photos += size
      if (photo.flags.archived === true) summary.archiveCount++
    }
  }
  return summary
}
