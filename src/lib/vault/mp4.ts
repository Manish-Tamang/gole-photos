const MAC_EPOCH_OFFSET = 2082844800
const MAX_MOOV_BYTES = 32 * 1024 * 1024

type Box = { type: string; start: number; size: number; header: number }

function readType(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  )
}

function parseBox(view: DataView, offset: number, limit: number): Box | null {
  if (offset + 8 > limit) return null
  let size = view.getUint32(offset)
  const type = readType(view, offset + 4)
  let header = 8
  if (size === 1) {
    if (offset + 16 > limit) return null
    size = Number(view.getBigUint64(offset + 8))
    header = 16
  } else if (size === 0) {
    size = limit - offset
  }
  if (size < header) return null
  return { type, start: offset, size, header }
}

async function findTopLevel(file: Blob, type: string): Promise<Box | null> {
  let offset = 0
  for (let i = 0; i < 64 && offset + 8 <= file.size; i++) {
    const head = new DataView(await file.slice(offset, offset + 16).arrayBuffer())
    const box = parseBox(head, 0, file.size - offset)
    if (!box) return null
    if (box.type === type) return { ...box, start: offset }
    offset += box.size
  }
  return null
}

export async function readMp4CreationTime(file: Blob): Promise<number | null> {
  try {
    const moov = await findTopLevel(file, 'moov')
    if (!moov || moov.size > MAX_MOOV_BYTES) return null
    const view = new DataView(await file.slice(moov.start, moov.start + moov.size).arrayBuffer())
    let offset = moov.header
    while (offset + 8 <= view.byteLength) {
      const box = parseBox(view, offset, view.byteLength)
      if (!box) return null
      if (box.type === 'mvhd') {
        const body = offset + box.header
        const version = view.getUint8(body)
        const seconds = version === 1 ? Number(view.getBigUint64(body + 4)) : view.getUint32(body + 4)
        if (seconds <= MAC_EPOCH_OFFSET) return null
        const time = (seconds - MAC_EPOCH_OFFSET) * 1000
        return time > Date.now() + 86_400_000 ? null : time
      }
      offset += box.size
    }
    return null
  } catch {
    return null
  }
}
