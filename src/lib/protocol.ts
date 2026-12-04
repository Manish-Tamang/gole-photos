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
export const MIN_PASSPHRASE_LENGTH = 12
export const SESSION_EXPIRED = 'Session expired'

export const KDF_DEFAULTS = {
  algorithm: 'argon2id',
  memory: 65536,
  iterations: 3,
  parallelism: 1,
} as const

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

export const setupInputSchema = z.object({
  setupToken: z.string().min(1).max(512),
  remember: z.boolean(),
  authKey: authKeySchema,
  kdf: kdfSchema,
  wrappedKey: sealedSchema,
})

export const unlockInputSchema = z.object({
  authKey: authKeySchema,
  remember: z.boolean(),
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
export type SetupInput = z.infer<typeof setupInputSchema>
export type CreateItemInput = z.infer<typeof createItemInputSchema>

export type VaultStatus = { initialized: false } | { initialized: true; kdf: KdfParams; authenticated: boolean }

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
