import { createFileRoute } from '@tanstack/react-router'
import { itemIdInputSchema } from '#/lib/protocol'
import { deleteVaultItem } from '#/server/items.server'
import { mobile } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/items/$id')({
  server: {
    handlers: {
      DELETE: ({ request, params }) =>
        mobile(request, async () => {
          await deleteVaultItem(itemIdInputSchema.parse(params).id)
          return { ok: true }
        }),
    },
  },
})
