const DB_NAME = 'encript'
const STORE = 'keys'
const RECORD = 'device'

export type DeviceKey = { salt: string; key: CryptoKey }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export async function saveDeviceKey(record: DeviceKey): Promise<void> {
  await run('readwrite', (store) => store.put(record, RECORD))
}

export async function loadDeviceKey(): Promise<DeviceKey | null> {
  try {
    const record = await run<DeviceKey | undefined>('readonly', (store) => store.get(RECORD))
    return record && record.key instanceof CryptoKey && typeof record.salt === 'string' ? record : null
  } catch {
    return null
  }
}

export async function clearDeviceKey(): Promise<void> {
  await run('readwrite', (store) => store.delete(RECORD)).catch(() => undefined)
}
