import { Logo } from './logo'

export function Splash() {
  return (
    <div role="status" aria-label="Loading Gole Photos" className="fixed inset-0 z-50 grid place-items-center bg-surface">
      <Logo className="size-20" />
      <p className="absolute bottom-12 animate-fade text-[24px] tracking-[-0.02em] text-ink">
        <span className="font-semibold">Gole</span> <span className="font-normal text-muted">Photos</span>
      </p>
    </div>
  )
}
