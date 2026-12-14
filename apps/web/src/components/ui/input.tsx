import type { InputHTMLAttributes } from 'react'
import { cn } from '#/lib/cn'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-12 w-full rounded-(--radius-control) border border-line bg-transparent px-4 text-[15px] text-ink placeholder:text-muted transition-colors focus:border-brand focus:outline-none',
        className,
      )}
      {...props}
    />
  )
}
