import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from '#/components/ui/icon'
import { cn } from '#/lib/cn'

type DialogProps = {
  open: boolean
  onClose: () => void
  label: string
  className?: string
  dismissible?: boolean
  children: ReactNode
}

export function Dialog({ open, onClose, label, className, dismissible = true, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className={cn(
        'm-auto max-h-[92vh] w-[min(92vw,960px)] overflow-hidden rounded-3xl bg-raised p-0 text-ink shadow-2xl backdrop:bg-scrim/50',
        className,
      )}
    >
      {open ? (
        <div className="relative">
          {dismissible ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-full text-muted hover:bg-hover hover:text-ink"
          >
            <Icon name="close" className="size-4" />
          </button>
          ) : null}
          {children}
        </div>
      ) : null}
    </dialog>
  )
}
