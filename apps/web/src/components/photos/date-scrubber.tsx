import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { cn } from '#/lib/cn'

type Mark = { top: number; label: string; year: string }
type Day = { top: number; label: string }

type DateScrubberProps = {
  target: RefObject<HTMLElement | null>
  content: RefObject<HTMLElement | null>
  onEnabled: (enabled: boolean) => void
}

const HANDLE = 40
const LABEL_GAP = 20

export function DateScrubber({ target, content, onEnabled }: DateScrubberProps) {
  const track = useRef<HTMLDivElement>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const [days, setDays] = useState<Day[]>([])
  const [scroll, setScroll] = useState(0)
  const [max, setMax] = useState(0)
  const [view, setView] = useState(0)
  const [height, setHeight] = useState(0)
  const [awake, setAwake] = useState(false)
  const [hover, setHover] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const element = target.current
    const inner = content.current
    if (!element || !inner) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const base = element.getBoundingClientRect().top - element.scrollTop
        const nodes = element.querySelectorAll<HTMLElement>('[data-month-label]')
        setMarks(
          Array.from(nodes, (node) => ({
            top: Math.max(0, node.getBoundingClientRect().top - base - 24),
            label: node.dataset.monthLabel ?? '',
            year: node.dataset.monthYear ?? '',
          })),
        )
        setDays(
          Array.from(element.querySelectorAll<HTMLElement>('[data-day-label]'), (node) => ({
            top: node.getBoundingClientRect().top - base,
            label: node.dataset.dayLabel ?? '',
          })),
        )
        setMax(Math.max(0, element.scrollHeight - element.clientHeight))
        setView(element.clientHeight)
        setScroll(element.scrollTop)
        setHeight(track.current?.clientHeight ?? 0)
      })
    }
    let idle = 0
    const onScroll = () => {
      setScroll(element.scrollTop)
      setAwake(true)
      window.clearTimeout(idle)
      idle = window.setTimeout(() => setAwake(false), 1500)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(inner)
    element.addEventListener('scroll', onScroll, { passive: true })
    measure()
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(idle)
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
    }
  }, [target, content])

  const usable = Math.max(1, height - HANDLE)
  const enabled = marks.length > 1 && max > view * 1.5
  useEffect(() => {
    onEnabled(enabled)
  }, [enabled, onEnabled])

  useEffect(() => () => onEnabled(false), [onEnabled])

  const handleTop = max > 0 ? (Math.min(scroll, max) / max) * usable : 0

  const years = useMemo(() => {
    const result: Array<{ year: string; top: number }> = []
    let last = -Infinity
    for (let index = 0; index < marks.length; index++) {
      const mark = marks[index]
      if (!mark || (index > 0 && marks[index - 1]?.year === mark.year)) continue
      const top = (Math.min(mark.top, max) / Math.max(1, max)) * usable + HANDLE / 2
      if (top - last < LABEL_GAP) continue
      result.push({ year: mark.year, top })
      last = top
    }
    return result
  }, [marks, max, usable])

  const current = useMemo(() => {
    let label = marks[0]?.label ?? ''
    for (const mark of marks) {
      if (mark.top <= scroll + 1) label = mark.label
      else break
    }
    return label
  }, [marks, scroll])

  const day = useMemo(() => {
    let low = 0
    let high = days.length - 1
    let found = -1
    while (low <= high) {
      const middle = (low + high) >> 1
      if ((days[middle]?.top ?? 0) <= scroll + 8) {
        found = middle
        low = middle + 1
      } else {
        high = middle - 1
      }
    }
    return days[Math.max(0, found)]?.label ?? ''
  }, [days, scroll])

  const scrollTo = useCallback(
    (clientY: number) => {
      const element = target.current
      const rect = track.current?.getBoundingClientRect()
      if (!element || !rect) return
      const fraction = Math.min(1, Math.max(0, (clientY - rect.top - HANDLE / 2) / usable))
      element.scrollTop = fraction * max
    },
    [target, usable, max],
  )

  if (!enabled) return <div ref={track} className="pointer-events-none absolute inset-y-4 right-0 w-0" />

  const active = dragging || hover
  const visible = active || awake

  return (
    <>
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute top-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-raised px-5 py-2.5 text-[15px] font-medium whitespace-nowrap text-ink shadow-md transition-[opacity,translate] duration-200',
          (awake || dragging) && day && scroll > 40 ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0',
        )}
      >
        {day}
      </span>
      <div
        ref={track}
        role="scrollbar"
        aria-controls="library"
        aria-orientation="vertical"
        aria-valuenow={Math.round(max > 0 ? (scroll / max) * 100 : 0)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={current}
        className="absolute inset-y-4 right-0 z-10 w-8 cursor-pointer touch-none select-none"
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragging(true)
          scrollTo(event.clientY)
        }}
        onPointerMove={(event) => dragging && scrollTo(event.clientY)}
        onPointerUp={(event) => {
          event.currentTarget.releasePointerCapture(event.pointerId)
          setDragging(false)
        }}
        onPointerCancel={() => setDragging(false)}
      >
        <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-200', active ? 'opacity-100' : 'opacity-0')}>
          {years.map(({ year, top }) => (
            <span
              key={year}
              style={{ top }}
              className="absolute right-4 -translate-y-1/2 rounded-full bg-panel/90 px-1.5 text-[11px] font-medium text-muted tabular-nums"
            >
              {year}
            </span>
          ))}
        </div>
        <div
          style={{ transform: `translateY(${handleTop}px)` }}
          className={cn(
            'pointer-events-none absolute top-0 right-1 flex h-10 items-center transition-opacity duration-300',
            visible ? 'opacity-100' : 'opacity-0',
          )}
        >
          {active && current ? (
            <span className="mr-2 rounded-full bg-raised px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-ink shadow-md">
              {current}
            </span>
          ) : null}
          <span
            className={cn(
              'h-10 w-1.5 rounded-full transition-[width,background-color] duration-150',
              active ? 'w-2 bg-brand' : 'bg-muted/60',
            )}
          />
        </div>
      </div>
    </>
  )
}
