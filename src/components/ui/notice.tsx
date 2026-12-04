import type { ReactNode } from 'react'
import { cn } from '#/lib/cn'

type Tone = 'info' | 'danger' | 'warning'

const tones: Record<Tone, string> = {
  info: 'border-l-brand',
  danger: 'border-l-danger text-danger',
  warning: 'border-l-warning',
}

export function Notice({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'note'}
      className={cn('rounded-r-lg border-l-2 bg-band px-3 py-2 text-[13px] text-ink', tones[tone])}
    >
      {children}
    </div>
  )
}
