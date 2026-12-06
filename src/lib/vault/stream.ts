import type { DecryptedItem } from './decrypt'

type Registration = { token: string; id: string; key: CryptoKey; urls: string[]; size: number; mime: string }

export type VideoStream = { url: string; close: () => void }

const open = new Map<string, Registration>()
let installing: Promise<boolean> | null = null

function send(target: ServiceWorker, registration: Registration): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = window.setTimeout(() => resolve(false), 3000)
    channel.port1.onmessage = () => {
      window.clearTimeout(timer)
      resolve(true)
    }
    target.postMessage({ type: 'register', ...registration }, [channel.port2])
  })
}

function install(): Promise<boolean> {
  installing ??= (async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return false
    const container = navigator.serviceWorker
    container.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as { type?: string; token?: string } | null
      if (data?.type !== 'need' || !data.token) return
      const registration = open.get(data.token)
      const source = event.source instanceof ServiceWorker ? event.source : container.controller
      if (registration && source) void send(source, registration)
    })
    await container.register('/stream-sw.js', { scope: '/' })
    await container.ready
    return true
  })().catch(() => {
    installing = null
    return false
  })
  return installing
}

async function controller(): Promise<ServiceWorker | null> {
  if (!(await install())) return null
  const container = navigator.serviceWorker
  if (container.controller) return container.controller
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 3000)
    container.addEventListener(
      'controllerchange',
      () => {
        window.clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
  return container.controller
}

export function prepareStreaming(): void {
  void install()
}

export async function openVideoStream(photo: DecryptedItem): Promise<VideoStream | null> {
  const target = await controller()
  if (!target) return null
  const registration: Registration = {
    token: crypto.randomUUID(),
    id: photo.item.id,
    key: photo.fileKey,
    urls: photo.item.chunks,
    size: photo.meta.size,
    mime: photo.meta.type || 'video/mp4',
  }
  if (!(await send(target, registration))) return null
  open.set(registration.token, registration)
  return {
    url: new URL(`/__stream/${registration.token}`, window.location.origin).href,
    close: () => {
      open.delete(registration.token)
      navigator.serviceWorker.controller?.postMessage({ type: 'close', token: registration.token })
    },
  }
}

export function clearStreams(): void {
  open.clear()
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: 'clear' })
  }
}
