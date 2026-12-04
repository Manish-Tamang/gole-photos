import { Link } from '@tanstack/react-router'
import { Logo } from './logo'

export function Brand() {
  return (
    <Link to="/" className="flex h-10 items-center gap-2.5 rounded-full pr-2 text-[22px] tracking-[-0.02em] text-ink">
      <Logo className="size-8" />
      <span>
        <span className="font-semibold">Gole</span> <span className="font-normal text-muted">Photos</span>
      </span>
    </Link>
  )
}
