import { createFileRoute } from '@tanstack/react-router'
import { createItemInputSchema, listItemsInputSchema } from '#/lib/protocol'
import { createVaultItem, listVaultItems } from '#/server/items.server'
import { mobile, readBody } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/items')({
  server: {
    handlers: {
      GET: ({ request }) =>
        mobile(request, async () => {
          const params = new URL(request.url).searchParams
          const createdAt = params.get('beforeCreatedAt')
          const id = params.get('beforeId')
          const { before } = listItemsInputSchema.parse({ before: createdAt && id ? { createdAt, id } : null })
          return listVaultItems(before)
        }),
      POST: ({ request }) =>
        mobile(request, async () => createVaultItem(await readBody(request, createItemInputSchema))),
    },
  },
})
