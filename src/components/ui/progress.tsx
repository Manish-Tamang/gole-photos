import { cn } from '#/lib/cn'

export function Progress({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'danger' | 'success' }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1 w-full overflow-hidden rounded-full bg-line"
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-300',
          tone === 'brand' && 'bg-brand',
          tone === 'danger' && 'bg-danger',
          tone === 'success' && 'bg-success',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
