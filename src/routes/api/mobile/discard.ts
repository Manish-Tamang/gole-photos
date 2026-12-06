import { createFileRoute } from '@tanstack/react-router'
import { discardAssetsInputSchema } from '#/lib/protocol'
import { discardUnusedAssets } from '#/server/items.server'
import { mobile, readBody } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/discard')({
  server: {
    handlers: {
      POST: ({ request }) =>
        mobile(request, async () => {
          await discardUnusedAssets((await readBody(request, discardAssetsInputSchema)).assetIds)
          return { ok: true }
        }),
    },
  },
})
