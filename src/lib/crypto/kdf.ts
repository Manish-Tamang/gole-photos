import { argon2id } from 'hash-wasm'
import { KDF_DEFAULTS, type KdfParams } from '#/lib/protocol'
import { hkdfInfo } from './aad'
import { fromBase64, randomBytes, toBase64, utf8 } from './encoding'

export type DerivedKeys = {
  kek: CryptoKey
  authKey: string
}

export function createKdfParams(): KdfParams {
  return { ...KDF_DEFAULTS, salt: toBase64(randomBytes(16)) }
}

export async function deriveKeys(passphrase: string, params: KdfParams): Promise<DerivedKeys> {
  const root = await argon2id({
    password: utf8(passphrase.normalize('NFKC')),
    salt: fromBase64(params.salt),
    memorySize: params.memory,
    iterations: params.iterations,
    parallelism: params.parallelism,
    hashLength: 32,
    outputType: 'binary',
  })

  const base = await crypto.subtle.importKey('raw', new Uint8Array(root), 'HKDF', false, ['deriveKey', 'deriveBits'])
  root.fill(0)

  const hkdf = (info: Uint8Array<ArrayBuffer>) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info })

  const kek = await crypto.subtle.deriveKey(hkdf(hkdfInfo.kek), base, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ])
  const authBits = await crypto.subtle.deriveBits(hkdf(hkdfInfo.auth), base, 256)

  return { kek, authKey: toBase64(new Uint8Array(authBits)) }
}
