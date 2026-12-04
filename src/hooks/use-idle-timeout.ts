import { useEffect, useRef } from 'react'

const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

export function useIdleTimeout(ms: number, onIdle: (() => void) | null): void {
  const callback = useRef(onIdle)
  callback.current = onIdle

  useEffect(() => {
    if (!onIdle) return
    let timer = window.setTimeout(() => callback.current?.(), ms)
    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => callback.current?.(), ms)
    }
    for (const event of EVENTS) window.addEventListener(event, reset, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const event of EVENTS) window.removeEventListener(event, reset)
    }
  }, [ms, onIdle])
}
