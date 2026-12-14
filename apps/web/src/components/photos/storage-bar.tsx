import { cn } from '#/lib/cn'
import { QUOTA_BYTES, type StorageSummary } from '#/lib/views'

export const STORAGE_COLORS = { photos: 'bg-brand', videos: 'bg-[#f29900]', bin: 'bg-[#9aa0a6]' } as const

export function StorageBar({ storage, className }: { storage: StorageSummary; className?: string }) {
  const parts = (['photos', 'videos', 'bin'] as const).map((key) => ({ key, share: storage[key] / QUOTA_BYTES }))
  return (
    <div
      role="progressbar"
      aria-label="Storage used"
      aria-valuenow={Math.round((storage.total / QUOTA_BYTES) * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('flex h-1.5 w-full overflow-hidden rounded-full bg-line', className)}
    >
      {parts.map(({ key, share }) =>
        share > 0 ? (
          <div key={key} className={cn('h-full', STORAGE_COLORS[key])} style={{ width: `${Math.max(0.4, share * 100)}%` }} />
        ) : null,
      )}
    </div>
  )
}
