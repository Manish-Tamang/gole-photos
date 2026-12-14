import type { DecryptedItem } from '#/lib/vault/decrypt'
import { groupTime, type Grouping } from '#/lib/views'

export type DayGroup = { key: string; label: string; photos: DecryptedItem[] }
export type MonthGroup = { key: string; label: string; short: string; year: number; days: DayGroup[] }

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

function dayLabel(date: Date, now: Date): string {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, now)) return 'Today'
  if (sameDay(date, yesterday)) return 'Yesterday'
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date)
}

function monthLabel(date: Date, now: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date)
}

const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })

export function groupByMonth(photos: DecryptedItem[], grouping: Grouping = 'captured'): MonthGroup[] {
  const now = new Date()
  const months: MonthGroup[] = []
  for (const photo of photos) {
    const date = new Date(groupTime(photo, grouping))
    const monthKey = `${date.getFullYear()}-${date.getMonth()}`
    const dayKey = `${monthKey}-${date.getDate()}`
    let month = months.at(-1)
    if (month?.key !== monthKey) {
      month = { key: monthKey, label: monthLabel(date, now), short: shortMonth.format(date), year: date.getFullYear(), days: [] }
      months.push(month)
    }
    let day = month.days.at(-1)
    if (day?.key !== dayKey) {
      day = { key: dayKey, label: dayLabel(date, now), photos: [] }
      month.days.push(day)
    }
    day.photos.push(photo)
  }
  return months
}

export function aspectRatio(photo: DecryptedItem): number {
  const { width, height } = photo.meta
  if (!width || !height) return 1
  return Math.min(2.5, Math.max(0.4, width / height))
}
