const CHUNK_SIZE = 3 * 1024 * 1024
const MAGIC = [0x45, 0x4e, 0x43, 0x01]
const IV_LENGTH = 12
const MAX_CACHED = 12
const READ_AHEAD = 3
const MAX_RESPONSE_CHUNKS = 2
const PREFIX = '/__stream/'

const streams = new Map()
const waiting = new Map()
const chunks = new Map()
const encoder = new TextEncoder()

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'register' && typeof data.token === 'string') {
    const stream = {
      token: data.token,
      id: data.id,
      key: data.key,
      urls: data.urls,
      size: data.size,
      type: data.mime || 'video/mp4',
    }
    streams.set(stream.token, stream)
    for (const resolve of waiting.get(stream.token) ?? []) resolve(stream)
    waiting.delete(stream.token)
    event.ports[0]?.postMessage('ok')
  } else if (data.type === 'clear') {
    streams.clear()
    chunks.clear()
  } else if (data.type === 'close' && typeof data.token === 'string') {
    streams.delete(data.token)
    for (const key of [...chunks.keys()]) if (key.startsWith(`${data.token}:`)) chunks.delete(key)
  }
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return
  event.respondWith(serve(event, url.pathname.slice(PREFIX.length).split('/')[0]))
})

async function lookup(token, clientId) {
  const known = streams.get(token)
  if (known) return known
  const found = new Promise((resolve) => {
    const list = waiting.get(token) ?? []
    list.push(resolve)
    waiting.set(token, list)
  })
  const client = clientId ? await self.clients.get(clientId) : null
  const targets = client ? [client] : await self.clients.matchAll({ type: 'window' })
  for (const target of targets) target.postMessage({ type: 'need', token })
  return Promise.race([found, new Promise((resolve) => setTimeout(() => resolve(null), 5000))])
}

function load(stream, index) {
  const key = `${stream.token}:${index}`
  const cached = chunks.get(key)
  if (cached) {
    chunks.delete(key)
    chunks.set(key, cached)
    return cached
  }
  const pending = (async () => {
    const response = await fetch(stream.urls[index], { credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new Error(`Download failed (${response.status})`)
    const sealed = new Uint8Array(await response.arrayBuffer())
    if (sealed.length < MAGIC.length + IV_LENGTH || MAGIC.some((byte, i) => sealed[i] !== byte)) {
      throw new Error('Unknown blob format')
    }
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: sealed.subarray(MAGIC.length, MAGIC.length + IV_LENGTH),
        additionalData: encoder.encode(`encript/v1/chunk/${stream.id}/${index}/${stream.urls.length}`),
      },
      stream.key,
      sealed.subarray(MAGIC.length + IV_LENGTH),
    )
    return new Uint8Array(plain)
  })()
  pending.catch(() => chunks.delete(key))
  chunks.set(key, pending)
  while (chunks.size > MAX_CACHED) chunks.delete(chunks.keys().next().value)
  return pending
}

async function serve(event, token) {
  const stream = await lookup(token, event.clientId)
  if (!stream) return new Response('Not found', { status: 404 })
  const size = stream.size
  let start = 0
  let end = size - 1
  const range = event.request.headers.get('range')
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    if (!match || (match[1] === '' && match[2] === '')) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    if (match[1] === '') {
      start = Math.max(0, size - Number(match[2]))
    } else {
      start = Number(match[1])
      if (match[2] !== '') end = Math.min(size - 1, Number(match[2]))
    }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    const first = Math.floor(start / CHUNK_SIZE)
    end = Math.min(end, (first + MAX_RESPONSE_CHUNKS) * CHUNK_SIZE - 1)
  }
  const headers = {
    'Content-Type': stream.type,
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  }
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  const status = range ? 206 : 200
  if (event.request.method === 'HEAD') return new Response(null, { status, headers })

  let position = start
  const body = new ReadableStream(
    {
      async pull(controller) {
        try {
          const index = Math.floor(position / CHUNK_SIZE)
          const data = await load(stream, index)
          for (let ahead = index + 1; ahead <= index + READ_AHEAD; ahead++) {
            if (ahead < stream.urls.length) load(stream, ahead).catch(() => undefined)
          }
          const offset = position - index * CHUNK_SIZE
          const stop = Math.min(data.length, end - index * CHUNK_SIZE + 1)
          if (offset >= stop) throw new Error('Range is outside the file')
          controller.enqueue(data.slice(offset, stop))
          position += stop - offset
          if (position > end) controller.close()
        } catch (error) {
          controller.error(error)
        }
      },
    },
    { highWaterMark: 0 },
  )
  return new Response(body, { status, headers })
}
