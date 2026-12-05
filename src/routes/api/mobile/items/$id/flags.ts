import { createFileRoute } from '@tanstack/react-router'
import { sealedSchema, uuidSchema } from '#/lib/protocol'
import { setVaultItemFlags } from '#/server/items.server'
import { mobile, readBody } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/items/$id/flags')({
  server: {
    handlers: {
      PUT: ({ request, params }) =>
        mobile(request, async () => {
          await setVaultItemFlags(uuidSchema.parse(params.id), await readBody(request, sealedSchema))
          return { ok: true }
        }),
    },
  },
})
