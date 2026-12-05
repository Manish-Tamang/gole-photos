import { createFileRoute } from '@tanstack/react-router'
import { discardAssetsInputSchema } from '#/lib/protocol'
import { deleteAssets } from '#/server/items.server'
import { mobile, readBody } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/discard')({
  server: {
    handlers: {
      POST: ({ request }) =>
        mobile(request, async () => {
          await deleteAssets((await readBody(request, discardAssetsInputSchema)).assetIds)
          return { ok: true }
        }),
    },
  },
})
