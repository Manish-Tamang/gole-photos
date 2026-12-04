import { useRef, useState, useEffect } from 'react'
import { Icon } from '#/components/ui/icon'
import { useInView } from '#/hooks/use-in-view'
import { useThumbnail } from '#/hooks/use-thumbnail'
import type { Memory } from '#/lib/memories'
import type { DecryptedItem } from '#/lib/vault/decrypt'

type MemoriesRowProps = {
  memories: Memory[]
  onOpen: (photos: DecryptedItem[]) => void
}

export function MemoriesRow({ memories, onOpen }: MemoriesRowProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const update = () =>
      setEdges({
        start: element.scrollLeft <= 4,
        end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 4,
      })
    update()
    element.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => {
      element.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [memories])

  const scroll = (direction: 1 | -1) => {
    const element = scroller.current
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.8, behavior: 'smooth' })
  }

  if (memories.length === 0) return null

  return (
    <section aria-label="Memories" className="relative mb-6">
      <div ref={scroller} className="flex snap-x gap-4 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none]">
        {memories.map((memory) => (
          <MemoryCard key={memory.key} memory={memory} onOpen={onOpen} />
        ))}
      </div>
      {edges.start ? null : (
        <button
          type="button"
          aria-label="Previous memories"
          onClick={() => scroll(-1)}
          className="absolute top-1/2 -left-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-raised text-ink shadow-lg ring-1 ring-line"
        >
          <Icon name="chevron_left" className="size-5" />
        </button>
      )}
      {edges.end ? null : (
        <button
          type="button"
          aria-label="More memories"
          onClick={() => scroll(1)}
          className="absolute top-1/2 -right-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-brand text-on-brand shadow-lg"
        >
          <Icon name="chevron_right" className="size-5" />
        </button>
      )}
    </section>
  )
}

function MemoryCard({ memory, onOpen }: { memory: Memory; onOpen: (photos: DecryptedItem[]) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const visible = useInView(ref, '200px')
  const cover = memory.photos[0]
  const url = useThumbnail(cover!, visible && Boolean(cover))

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onOpen(memory.photos)}
      className="relative aspect-[1.3] w-[min(78vw,320px)] shrink-0 snap-start overflow-hidden rounded-2xl bg-band text-left"
    >
      {url ? <img src={url} alt="" className="size-full object-cover" draggable={false} /> : null}
      <span className="absolute inset-0 bg-linear-to-t from-scrim/70 via-scrim/10 to-transparent" />
      <span className="absolute inset-x-4 bottom-4 text-white">
        <span className="block text-2xl font-medium tracking-[-0.02em]">{memory.title}</span>
        <span className="block text-sm text-white/85">{memory.subtitle}</span>
      </span>
    </button>
  )
}
