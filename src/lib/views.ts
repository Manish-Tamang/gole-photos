import { isVideo, type DecryptedItem } from '#/lib/vault/decrypt'

export const VIEWS = ['photos', 'favorites', 'videos'] as const
export type View = (typeof VIEWS)[number]

export function parseView(value: unknown): View {
  return VIEWS.includes(value as View) ? (value as View) : 'photos'
}

export function filterView(photos: DecryptedItem[], view: View): DecryptedItem[] {
  if (view === 'favorites') return photos.filter((photo) => photo.flags.favorite)
  if (view === 'videos') return photos.filter(isVideo)
  return photos
}
