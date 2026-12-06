import { useCallback, useRef, useState } from 'react'
import { errorMessage } from '#/lib/format'
import type { VaultItem } from '#/lib/protocol'
import { mediaKind } from '#/lib/vault/media'
import { encryptAndUpload } from '#/lib/vault/upload'

const CONCURRENCY = 3

export type UploadTask = {
  id: string
  name: string
  size: number
  status: 'queued' | 'uploading' | 'done' | 'failed' | 'skipped'
  progress: number
  error?: string
}

export function useUploads(
  masterKey: CryptoKey,
  onUploaded: (item: VaultItem) => Promise<void>,
  known: () => ReadonlySet<string>,
) {
  const [tasks, setTasks] = useState<UploadTask[]>([])
  const queue = useRef<Array<{ id: string; file: File }>>([])
  const workers = useRef(0)
  const failedFiles = useRef(new Map<string, File>())

  const update = useCallback(
    (id: string, patch: Partial<UploadTask>) =>
      setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...patch } : task))),
    [],
  )

  const work = useCallback(async () => {
    workers.current++
    try {
      for (let next = queue.current.shift(); next; next = queue.current.shift()) {
        const { id, file } = next
        update(id, { status: 'uploading' })
        try {
          const item = await encryptAndUpload(file, masterKey, ({ uploaded, total }) =>
            update(id, { progress: total ? uploaded / total : 0 }),
          )
          await onUploaded(item)
          update(id, { status: 'done', progress: 1 })
        } catch (error) {
          console.error(`Upload failed: ${file.name}`, error)
          failedFiles.current.set(id, file)
          update(id, { status: 'failed', error: errorMessage(error, 'Upload failed') })
        }
      }
    } finally {
      workers.current--
    }
  }, [masterKey, onUploaded, update])

  const add = useCallback(
    (files: File[]) => {
      const media = files.filter((file) => mediaKind(file.type) !== null)
      if (media.length === 0) return
      const library = known()
      const pending = new Set(queue.current.map(({ file }) => `${file.name}|${file.size}`))
      const added: Array<{ id: string; file: File; skip: boolean }> = []
      for (const file of media) {
        const key = `${file.name}|${file.size}`
        added.push({ id: crypto.randomUUID(), file, skip: library.has(key) || pending.has(key) })
        pending.add(key)
      }
      queue.current.push(...added.filter(({ skip }) => !skip).map(({ id, file }) => ({ id, file })))
      setTasks((current) => [
        ...current,
        ...added.map(({ id, file, skip }) => ({
          id,
          name: file.name,
          size: file.size,
          status: skip ? ('skipped' as const) : ('queued' as const),
          progress: skip ? 1 : 0,
        })),
      ])
      while (workers.current < CONCURRENCY && queue.current.length > 0) void work()
    },
    [work],
  )

  const retryFailed = useCallback(() => {
    const again = [...failedFiles.current]
    if (again.length === 0) return
    failedFiles.current.clear()
    const ids = new Set(again.map(([id]) => id))
    queue.current.push(...again.map(([id, file]) => ({ id, file })))
    setTasks((current) =>
      current.map((task) => (ids.has(task.id) ? { ...task, status: 'queued' as const, progress: 0, error: undefined } : task)),
    )
    while (workers.current < CONCURRENCY && queue.current.length > 0) void work()
  }, [work])

  const clearFinished = useCallback(() => {
    failedFiles.current.clear()
    setTasks((current) => current.filter((task) => task.status === 'queued' || task.status === 'uploading'))
  }, [])

  return { tasks, add, retryFailed, clearFinished }
}
