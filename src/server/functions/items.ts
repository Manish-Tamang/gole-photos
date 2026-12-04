import { randomUUID } from 'node:crypto'
import { createServerFn } from '@tanstack/react-start'
import {
  createItemInputSchema,
  discardAssetsInputSchema,
  FORMAT_VERSION,
  itemIdInputSchema,
  setFlagsInputSchema,
  listItemsInputSchema,
  PAGE_SIZE,
  type VaultItem,
} from '#/lib/protocol'
import { HttpError, requireSession } from '../middleware'
import { ITEM_TYPE, itemDocumentId, sanity } from '../sanity.server'

const reference = (assetId: string) => ({ _type: 'reference' as const, _ref: assetId })

const ITEM_PROJECTION = `{
  "id": itemId,
  "createdAt": _createdAt,
  key,
  meta,
  flags,
  "thumb": thumb->url,
  "chunks": chunks[]->url
}`

async function deleteAssets(assetIds: string[]): Promise<void> {
  await Promise.allSettled(assetIds.map((assetId) => sanity().delete(assetId)))
}

export const listItems = createServerFn({ method: 'GET' })
  .middleware([requireSession])
  .validator(listItemsInputSchema)
  .handler(async ({ data }) => {
    const items = await sanity().fetch<VaultItem[]>(
      `*[_type == $type && (!defined($at) || _createdAt < $at || (_createdAt == $at && _id < $cursorId))]
        | order(_createdAt desc, _id desc)[0...$limit]${ITEM_PROJECTION}`,
      {
        type: ITEM_TYPE,
        at: data.before?.createdAt ?? null,
        cursorId: data.before ? itemDocumentId(data.before.id) : null,
        limit: PAGE_SIZE,
      },
    )
    return { items, hasMore: items.length === PAGE_SIZE }
  })

export const createItem = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(createItemInputSchema)
  .handler(async ({ data }) => {
    const _id = itemDocumentId(data.id)
    await sanity().create({
      _id,
      _type: ITEM_TYPE,
      itemId: data.id,
      version: FORMAT_VERSION,
      key: data.key,
      meta: data.meta,
      thumb: data.thumb ? reference(data.thumb) : null,
      chunks: data.chunks.map((assetId) => ({ _key: randomUUID(), ...reference(assetId) })),
    })
    const created = await sanity().fetch<VaultItem | null>(`*[_id == $id][0]${ITEM_PROJECTION}`, { id: _id })
    if (!created) throw new HttpError(500, 'Item was not saved')
    return created
  })

export const deleteItem = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(itemIdInputSchema)
  .handler(async ({ data }) => {
    const id = itemDocumentId(data.id)
    const refs = await sanity().fetch<{ thumb: string | null; chunks: string[] } | null>(
      `*[_id == $id][0]{ "thumb": thumb._ref, "chunks": chunks[]._ref }`,
      { id },
    )
    if (!refs) throw new HttpError(404, 'Item not found')
    await sanity().delete(id)
    await deleteAssets([...refs.chunks, ...(refs.thumb ? [refs.thumb] : [])])
    return { ok: true as const }
  })

export const setItemFlags = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(setFlagsInputSchema)
  .handler(async ({ data }) => {
    const id = itemDocumentId(data.id)
    const exists = await sanity().fetch<string | null>(`*[_id == $id][0]._id`, { id })
    if (!exists) throw new HttpError(404, 'Item not found')
    await sanity().patch(id).set({ flags: data.flags }).commit()
    return { ok: true as const }
  })

export const discardAssets = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(discardAssetsInputSchema)
  .handler(async ({ data }) => {
    await deleteAssets(data.assetIds)
    return { ok: true as const }
  })
