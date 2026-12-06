import { z } from 'zod'

export const FORMAT_VERSION = 1
export const CHUNK_SIZE = 3 * 1024 * 1024
export const BLOB_MAGIC = new Uint8Array([0x45, 0x4e, 0x43, FORMAT_VERSION])
export const IV_LENGTH = 12
export const TAG_LENGTH = 16
export const MAX_BLOB_BYTES = CHUNK_SIZE + BLOB_MAGIC.length + IV_LENGTH + TAG_LENGTH
export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024
export const MAX_CHUNKS = Math.ceil(MAX_FILE_BYTES / CHUNK_SIZE)
export const PAGE_SIZE = 200
export const SESSION_EXPIRED = 'Session expired'

const base64 = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)

export const uuidSchema = z.uuid()
export const assetIdSchema = z.string().regex(/^file-[a-f0-9]{40}-[a-z0-9]{1,16}$/)

export const sealedSchema = z.object({
  iv: base64(24),
  data: base64(8192),
})

export const kdfSchema = z.object({
  algorithm: z.literal('argon2id'),
  salt: base64(64),
  memory: z.number().int().min(19456).max(1048576),
  iterations: z.number().int().min(2).max(32),
  parallelism: z.number().int().min(1).max(8),
})

export const authKeySchema = base64(64)

export const moveKeyInputSchema = z.object({
  authKey: authKeySchema,
  masterKey: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
})

export const createItemInputSchema = z.object({
  id: uuidSchema,
  key: sealedSchema,
  meta: sealedSchema,
  thumb: assetIdSchema.nullable(),
  chunks: z.array(assetIdSchema).min(1).max(MAX_CHUNKS),
})

export const itemIdInputSchema = z.object({ id: uuidSchema })

export const setFlagsInputSchema = z.object({ id: uuidSchema, flags: sealedSchema })

export const discardAssetsInputSchema = z.object({
  assetIds: z.array(assetIdSchema).min(1).max(MAX_CHUNKS + 1),
})

export const listItemsInputSchema = z.object({
  before: z.object({ createdAt: z.iso.datetime(), id: uuidSchema }).nullable(),
})

export type Sealed = z.infer<typeof sealedSchema>
export type KdfParams = z.infer<typeof kdfSchema>
export type CreateItemInput = z.infer<typeof createItemInputSchema>

export type VaultUser = { email: string; name: string; image: string | null }

export type VaultStatus =
  | { user: null }
  | { user: VaultUser; key: 'ready' }
  | { user: VaultUser; key: 'move'; kdf: KdfParams; wrappedKey: Sealed }

export type VaultItem = {
  id: string
  createdAt: string
  key: Sealed
  meta: Sealed
  flags: Sealed | null
  thumb: string | null
  chunks: string[]
}

export type ItemFlags = {
  favorite: boolean
  archived?: boolean
  trashedAt?: number | null
  albums?: string[]
}

export type ItemMeta = {
  name: string
  type: string
  size: number
  lastModified: number
  width: number | null
  height: number | null
  kind?: 'image' | 'video'
  takenAt?: number | null
  duration?: number | null
}
