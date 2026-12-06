import { useEffect, useRef, useState, type ReactNode } from 'react'

type MenuItem = { label: string; icon: ReactNode; onSelect: () => void }

type MenuProps = {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  items: MenuItem[]
  header?: ReactNode
}

export function Menu({ trigger, items, header }: MenuProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((value) => !value) })}
      {open ? (
        <ul role="menu" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl bg-raised py-2 shadow-xl ring-1 ring-line">
          {header ? <li role="presentation">{header}</li> : null}
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
                className="flex h-11 w-full items-center gap-4 px-4 text-left text-sm text-ink hover:bg-hover"
              >
                <span className="text-muted">{item.icon}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
