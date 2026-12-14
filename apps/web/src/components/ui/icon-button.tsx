import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '#/lib/cn'

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  tone?: 'default' | 'overlay'
  children: ReactNode
}

export function IconButton({ label, tone = 'default', className, children, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-40',
        tone === 'default' ? 'text-muted hover:bg-hover hover:text-ink' : 'text-white/90 hover:bg-white/10 hover:text-white',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
