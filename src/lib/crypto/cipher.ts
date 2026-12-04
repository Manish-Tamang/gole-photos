import { BLOB_MAGIC, IV_LENGTH, type Sealed } from '#/lib/protocol'
import { concat, fromBase64, fromUtf8, randomBytes, toBase64, utf8 } from './encoding'

export class DecryptionError extends Error {
  constructor(message = 'Could not decrypt data') {
    super(message)
    this.name = 'DecryptionError'
  }
}

export async function sealBytes(
  key: CryptoKey,
  plaintext: BufferSource,
  additionalData: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(IV_LENGTH)
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plaintext)
  return concat(BLOB_MAGIC, iv, new Uint8Array(ciphertext))
}

export async function openBytes(
  key: CryptoKey,
  blob: Uint8Array<ArrayBuffer>,
  additionalData: Uint8Array<ArrayBuffer>,
): Promise<ArrayBuffer> {
  if (!hasMagic(blob)) throw new DecryptionError('Unknown blob format')
  const iv = blob.subarray(BLOB_MAGIC.length, BLOB_MAGIC.length + IV_LENGTH)
  const ciphertext = blob.subarray(BLOB_MAGIC.length + IV_LENGTH)
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, ciphertext)
  } catch {
    throw new DecryptionError()
  }
}

export function hasMagic(blob: Uint8Array): boolean {
  if (blob.length < BLOB_MAGIC.length + IV_LENGTH) return false
  return BLOB_MAGIC.every((byte, i) => blob[i] === byte)
}

export async function sealJson(key: CryptoKey, value: unknown, additionalData: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = randomBytes(IV_LENGTH)
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, utf8(JSON.stringify(value)))
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }
}

export async function openJson<T>(key: CryptoKey, sealed: Sealed, additionalData: Uint8Array<ArrayBuffer>): Promise<T> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData },
      key,
      fromBase64(sealed.data),
    )
    return JSON.parse(fromUtf8(plaintext)) as T
  } catch {
    throw new DecryptionError()
  }
}
