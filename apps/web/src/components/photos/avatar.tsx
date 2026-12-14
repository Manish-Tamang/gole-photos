import { useState } from 'react'
import { cn } from '#/lib/cn'
import type { VaultUser } from '#/lib/protocol'

export function Avatar({ user, className }: { user: VaultUser; className?: string }) {
  const [broken, setBroken] = useState(false)
  if (user.image && !broken) {
    return (
      <img
        src={user.image}
        alt=""
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setBroken(true)}
        className={cn('rounded-full object-cover', className)}
      />
    )
  }
  return (
    <span className={cn('grid place-items-center rounded-full bg-brand text-sm font-medium text-on-brand', className)}>
      {(user.name || user.email).charAt(0).toUpperCase()}
    </span>
  )
}
