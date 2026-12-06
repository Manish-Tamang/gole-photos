import { createServerFn } from '@tanstack/react-start'
import {
  createItemInputSchema,
  discardAssetsInputSchema,
  itemIdInputSchema,
  listItemsInputSchema,
  setFlagsInputSchema,
} from '#/lib/protocol'
import { issueUploadTicket } from '../upload-ticket.server'
import { createVaultItem, deleteVaultItem, discardUnusedAssets, listVaultItems, setVaultItemFlags } from '../items.server'
import { requireSession } from '../middleware'

export const listItems = createServerFn({ method: 'GET' })
  .middleware([requireSession])
  .validator(listItemsInputSchema)
  .handler(({ data }) => listVaultItems(data.before))

export const getUploadTicket = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .handler(() => issueUploadTicket())

export const createItem = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(createItemInputSchema)
  .handler(({ data }) => createVaultItem(data))

export const deleteItem = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(itemIdInputSchema)
  .handler(async ({ data }) => {
    await deleteVaultItem(data.id)
    return { ok: true as const }
  })

export const setItemFlags = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(setFlagsInputSchema)
  .handler(async ({ data }) => {
    await setVaultItemFlags(data.id, data.flags)
    return { ok: true as const }
  })

export const discardAssets = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(discardAssetsInputSchema)
  .handler(async ({ data }) => {
    await discardUnusedAssets(data.assetIds)
    return { ok: true as const }
  })
