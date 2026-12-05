import { IV_LENGTH, type Sealed } from '#/lib/protocol'
import { aad } from './aad'
import { fromBase64, randomBytes, toBase64 } from './encoding'

const AES = { name: 'AES-GCM', length: 256 } as const

async function wrap(key: CryptoKey, wrappingKey: CryptoKey, additionalData: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = randomBytes(IV_LENGTH)
  const data = await crypto.subtle.wrapKey('raw', key, wrappingKey, { name: 'AES-GCM', iv, additionalData })
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }
}

function unwrap(
  sealed: Sealed,
  wrappingKey: CryptoKey,
  additionalData: Uint8Array<ArrayBuffer>,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    'raw',
    fromBase64(sealed.data),
    wrappingKey,
    { name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData },
    AES,
    false,
    usages,
  )
}

export async function exportPassphraseMasterKey(wrappedKey: Sealed, kek: CryptoKey): Promise<string> {
  const key = await crypto.subtle.unwrapKey(
    'raw',
    fromBase64(wrappedKey.data),
    kek,
    { name: 'AES-GCM', iv: fromBase64(wrappedKey.iv), additionalData: aad.vault() },
    AES,
    true,
    ['wrapKey', 'unwrapKey'],
  )
  return toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', key)))
}

export function importMasterKey(raw: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromBase64(raw), AES, false, ['wrapKey', 'unwrapKey'])
}

export async function createFileKey(
  masterKey: CryptoKey,
  itemId: string,
): Promise<{ fileKey: CryptoKey; wrappedKey: Sealed }> {
  const extractable = await crypto.subtle.generateKey(AES, true, ['encrypt', 'decrypt'])
  const wrappedKey = await wrap(extractable, masterKey, aad.key(itemId))
  const fileKey = await unwrapFileKey(wrappedKey, masterKey, itemId)
  return { fileKey, wrappedKey }
}

export function unwrapFileKey(wrappedKey: Sealed, masterKey: CryptoKey, itemId: string): Promise<CryptoKey> {
  return unwrap(wrappedKey, masterKey, aad.key(itemId), ['encrypt', 'decrypt'])
}
