import { capturedAt, isVideo, type DecryptedItem } from '#/lib/vault/decrypt'

export type Memory = { key: string; title: string; subtitle: string; photos: DecryptedItem[] }

const DAY = 86_400_000
const MAX_MEMORIES = 10

function cover(photos: DecryptedItem[]): DecryptedItem[] {
  const index = photos.findIndex((photo) => photo.item.thumb && !isVideo(photo))
  if (index <= 0) return photos
  const copy = [...photos]
  const [first] = copy.splice(index, 1)
  return first ? [first, ...copy] : copy
}

function yearsAgo(photos: DecryptedItem[], now: Date): Memory[] {
  const buckets = new Map<number, DecryptedItem[]>()
  for (const photo of photos) {
    const date = new Date(capturedAt(photo))
    const year = date.getFullYear()
    if (year >= now.getFullYear()) continue
    const anniversary = new Date(now.getFullYear(), date.getMonth(), date.getDate())
    if (Math.abs(anniversary.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) > 3 * DAY) {
      continue
    }
    buckets.set(year, [...(buckets.get(year) ?? []), photo])
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, items]) => {
      const years = now.getFullYear() - year
      return {
        key: `years-${year}`,
        title: `${years} ${years === 1 ? 'year' : 'years'} ago`,
        subtitle: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(
          new Date(capturedAt(items[0]!)),
        ),
        photos: cover(items),
      }
    })
}

function monthRecaps(photos: DecryptedItem[], now: Date): Memory[] {
  const buckets = new Map<string, { date: Date; items: DecryptedItem[] }>()
  for (const photo of photos) {
    const date = new Date(capturedAt(photo))
    const key = `${date.getFullYear()}-${date.getMonth()}`
    const bucket = buckets.get(key) ?? { date, items: [] }
    bucket.items.push(photo)
    buckets.set(key, bucket)
  }
  return [...buckets.entries()].map(([key, { date, items }]) => ({
    key: `month-${key}`,
    title: new Intl.DateTimeFormat(undefined, {
      month: 'long',
      year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    }).format(date),
    subtitle: `${items.length} ${items.length === 1 ? 'memory' : 'memories'}`,
    photos: cover(items),
  }))
}

export function buildMemories(photos: DecryptedItem[], now = new Date()): Memory[] {
  if (photos.length < 2) return []
  return [...yearsAgo(photos, now), ...monthRecaps(photos, now)].slice(0, MAX_MEMORIES)
}
