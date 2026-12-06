import '@tanstack/react-start/server-only'
import { PAGE_SIZE, type CreateItemInput, type Sealed, type VaultItem } from '#/lib/protocol'
import { db } from './db.server'
import { env } from './env.server'
import { HttpError } from './middleware'
import { sanity } from './sanity.server'

type Row = {
  id: string
  created_at: Date
  key: Sealed
  meta: Sealed
  flags: Sealed | null
  thumb: string | null
  chunks: string[]
}

const COLUMNS = 'id, created_at, key, meta, flags, thumb, chunks'

export function assetUrl(assetId: string): string {
  const match = /^file-([a-f0-9]{40})-([a-z0-9]{1,16})$/.exec(assetId)
  if (!match) throw new Error('Unexpected asset id')
  const { SANITY_PROJECT_ID, SANITY_DATASET } = env()
  return `https://cdn.sanity.io/files/${SANITY_PROJECT_ID}/${SANITY_DATASET}/${match[1]}.${match[2]}`
}

function toItem(row: Row): VaultItem {
  return {
    id: row.id,
    createdAt: row.created_at.toISOString(),
    key: row.key,
    meta: row.meta,
    flags: row.flags,
    thumb: row.thumb ? assetUrl(row.thumb) : null,
    chunks: row.chunks.map(assetUrl),
  }
}

export async function deleteAssets(assetIds: string[]): Promise<void> {
  await Promise.allSettled(assetIds.map((assetId) => sanity().delete(assetId)))
}

export async function discardUnusedAssets(assetIds: string[]): Promise<void> {
  const unique = [...new Set(assetIds)]
  if (unique.length === 0) return
  const { rows } = await db().query<{ id: string }>(
    `select distinct asset as id from vault_items, unnest(array_append(chunks, thumb)) as asset where asset = any($1::text[])`,
    [unique],
  )
  const used = new Set(rows.map((row) => row.id))
  await deleteAssets(unique.filter((id) => !used.has(id)))
}

export async function listVaultItems(before: { createdAt: string; id: string } | null) {
  const { rows } = before
    ? await db().query<Row>(
        `select ${COLUMNS} from vault_items where (created_at, id) < ($1::timestamptz, $2::uuid)
         order by created_at desc, id desc limit $3`,
        [before.createdAt, before.id, PAGE_SIZE],
      )
    : await db().query<Row>(`select ${COLUMNS} from vault_items order by created_at desc, id desc limit $1`, [PAGE_SIZE])
  return { items: rows.map(toItem), hasMore: rows.length === PAGE_SIZE }
}

async function missingAssets(assetIds: string[]): Promise<string[]> {
  const missing: string[] = []
  for (let start = 0; start < assetIds.length; start += 100) {
    const batch = assetIds.slice(start, start + 100)
    const documents = await sanity().getDocuments(batch)
    batch.forEach((id, index) => {
      if (documents[index]?._type !== 'sanity.fileAsset') missing.push(id)
    })
  }
  return missing
}

async function assertAssetsExist(assetIds: string[]): Promise<void> {
  let missing = [...new Set(assetIds)]
  for (const wait of [0, 500, 1500]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    missing = await missingAssets(missing)
    if (missing.length === 0) return
  }
  throw new HttpError(400, 'Some uploaded parts are missing')
}

export async function createVaultItem(data: CreateItemInput): Promise<VaultItem> {
  await assertAssetsExist([...data.chunks, ...(data.thumb ? [data.thumb] : [])])
  const { rows } = await db().query<Row>(
    `insert into vault_items (id, key, meta, thumb, chunks) values ($1, $2, $3, $4, $5)
     on conflict (id) do nothing returning ${COLUMNS}`,
    [data.id, data.key, data.meta, data.thumb, data.chunks],
  )
  const created = rows[0]
  if (created) return toItem(created)
  const { rows: existing } = await db().query<Row>(`select ${COLUMNS} from vault_items where id = $1`, [data.id])
  const same = existing[0]
  if (same && same.thumb === data.thumb && same.chunks.join() === data.chunks.join()) return toItem(same)
  throw new HttpError(409, 'Item already exists')
}

export async function deleteVaultItem(itemId: string): Promise<void> {
  const { rows } = await db().query<Pick<Row, 'thumb' | 'chunks'>>(
    'delete from vault_items where id = $1 returning thumb, chunks',
    [itemId],
  )
  const removed = rows[0]
  if (!removed) throw new HttpError(404, 'Item not found')
  await deleteAssets([...removed.chunks, ...(removed.thumb ? [removed.thumb] : [])])
}

export async function setVaultItemFlags(itemId: string, flags: Sealed): Promise<void> {
  const { rowCount } = await db().query('update vault_items set flags = $2, updated_at = now() where id = $1', [itemId, flags])
  if (!rowCount) throw new HttpError(404, 'Item not found')
}

export async function sampleItemKey(): Promise<{ id: string; key: Sealed } | null> {
  const { rows } = await db().query<{ id: string; key: Sealed }>('select id, key from vault_items limit 1')
  return rows[0] ?? null
}
