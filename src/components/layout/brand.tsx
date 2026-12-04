import { Link } from '@tanstack/react-router'
import { LockKeyhole } from 'lucide-react'

export function Brand() {
  return (
    <Link to="/" className="flex h-10 items-center gap-2.5 rounded-full pr-2 text-[20px] font-medium tracking-[-0.02em] text-ink">
      <span className="grid size-8 place-items-center rounded-[10px] bg-brand text-on-brand">
        <LockKeyhole className="size-4" strokeWidth={2.5} />
      </span>
      Encript
    </Link>
  )
}
