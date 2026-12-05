import '@tanstack/react-start/server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { aad } from '#/lib/crypto/aad'
import type { Sealed } from '#/lib/protocol'
import { db } from './db.server'
import { env } from './env.server'
import { HttpError } from './middleware'
import { itemDocumentId, sanity, VAULT_ID } from './sanity.server'

const AAD = Buffer.from('gole-photos/vault-key/v1')
const KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16

type Row = { iv: string; data: string }

function secret(): Buffer {
  return Buffer.from(env().VAULT_KEY_SECRET, 'base64url')
}

function seal(key: Buffer): Row {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', secret(), iv)
  cipher.setAAD(AAD)
  const data = Buffer.concat([cipher.update(key), cipher.final(), cipher.getAuthTag()])
  return { iv: iv.toString('base64'), data: data.toString('base64') }
}

function open(row: Row): Buffer {
  const data = Buffer.from(row.data, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', secret(), Buffer.from(row.iv, 'base64'))
  decipher.setAAD(AAD)
  decipher.setAuthTag(data.subarray(data.length - TAG_BYTES))
  const key = Buffer.concat([decipher.update(data.subarray(0, data.length - TAG_BYTES)), decipher.final()])
  if (key.length !== KEY_BYTES) throw new Error('Stored vault key has the wrong length')
  return key
}

export async function readVaultKey(): Promise<Buffer | null> {
  const { rows } = await db().query<Row>('select iv, data from vault_key where id = 1')
  return rows[0] ? open(rows[0]) : null
}

export async function hasVaultKey(): Promise<boolean> {
  const { rowCount } = await db().query('select 1 from vault_key where id = 1')
  return (rowCount ?? 0) > 0
}

export async function storeVaultKey(key: Buffer): Promise<Buffer> {
  if (key.length !== KEY_BYTES) throw new Error('A vault key is 32 bytes')
  const row = seal(key)
  await db().query('insert into vault_key (id, iv, data) values (1, $1, $2) on conflict (id) do nothing', [
    row.iv,
    row.data,
  ])
  const stored = await readVaultKey()
  if (!stored) throw new Error('Could not store the vault key')
  return stored
}

export function createVaultKey(): Promise<Buffer> {
  return storeVaultKey(randomBytes(KEY_BYTES))
}

export function opensItemKey(key: Buffer, item: { _id: string; key: Sealed }): boolean {
  try {
    const data = Buffer.from(item.key.data, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(item.key.iv, 'base64'))
    decipher.setAAD(aad.key(item._id.slice(itemDocumentId('').length)))
    decipher.setAuthTag(data.subarray(data.length - TAG_BYTES))
    decipher.update(data.subarray(0, data.length - TAG_BYTES))
    decipher.final()
    return true
  } catch {
    return false
  }
}

export function hasPassphraseVault(): Promise<boolean> {
  return sanity()
    .fetch<string | null>(`*[_id == $id][0]._id`, { id: VAULT_ID })
    .then(Boolean)
}

export async function libraryKey(): Promise<Buffer> {
  const stored = await readVaultKey()
  if (stored) return stored
  if (await hasPassphraseVault()) throw new HttpError(409, 'Enter your passphrase once to move the key')
  return createVaultKey()
}
