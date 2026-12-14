import exifr from 'exifr'
import { readMp4CreationTime } from './mp4'

const THUMB_EDGE = 480

export type MediaKind = 'image' | 'video'

export type MediaInfo = {
  kind: MediaKind
  width: number | null
  height: number | null
  duration: number | null
  takenAt: number | null
  thumbnail: Blob | null
}

export function mediaKind(type: string): MediaKind | null {
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('video/')) return 'video'
  return null
}

function validTime(value: unknown): number | null {
  const time = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : NaN
  return Number.isFinite(time) && time > 0 && time < Date.now() + 86_400_000 ? time : null
}

async function readExifDate(file: File): Promise<number | null> {
  try {
    const tags = (await exifr.parse(file, ['DateTimeOriginal', 'CreateDate', 'DateTimeDigitized'])) as
      | Record<string, unknown>
      | undefined
    return validTime(tags?.DateTimeOriginal) ?? validTime(tags?.CreateDate) ?? validTime(tags?.DateTimeDigitized)
  } catch {
    return null
  }
}

function drawThumbnail(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(1, THUMB_EDGE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) return Promise.resolve(null)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
}

async function inspectImage(file: File): Promise<Omit<MediaInfo, 'kind' | 'takenAt'>> {
  try {
    const bitmap = await createImageBitmap(file)
    try {
      return {
        width: bitmap.width,
        height: bitmap.height,
        duration: null,
        thumbnail: await drawThumbnail(bitmap, bitmap.width, bitmap.height),
      }
    } finally {
      bitmap.close()
    }
  } catch {
    return { width: null, height: null, duration: null, thumbnail: null }
  }
}

function once(target: EventTarget, success: string, timeoutMs = 15_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out')), timeoutMs)
    target.addEventListener(success, () => (clearTimeout(timer), resolve()), { once: true })
    target.addEventListener('error', () => (clearTimeout(timer), reject(new Error('Media error'))), { once: true })
  })
}

async function inspectVideo(file: File): Promise<Omit<MediaInfo, 'kind' | 'takenAt'>> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    const loaded = once(video, 'loadedmetadata')
    video.src = url
    await loaded
    const width = video.videoWidth || null
    const height = video.videoHeight || null
    const duration = Number.isFinite(video.duration) ? video.duration : null
    let thumbnail: Blob | null = null
    if (width && height) {
      const seeked = once(video, 'seeked')
      video.currentTime = Math.min(1, (duration ?? 0) / 10)
      await seeked
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) await once(video, 'loadeddata', 5_000)
      thumbnail = await drawThumbnail(video, width, height)
    }
    return { width, height, duration, thumbnail }
  } catch {
    return { width: null, height: null, duration: null, thumbnail: null }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export async function inspectMedia(file: File): Promise<MediaInfo> {
  const kind = mediaKind(file.type) ?? 'image'
  if (kind === 'video') {
    const [details, takenAt] = await Promise.all([inspectVideo(file), readMp4CreationTime(file)])
    return { kind, takenAt, ...details }
  }
  const [details, takenAt] = await Promise.all([inspectImage(file), readExifDate(file)])
  return { kind, takenAt, ...details }
}
