import { createFileRoute } from '@tanstack/react-router'
import { mobile } from '#/server/mobile.server'
import { libraryKey } from '#/server/vault-key.server'

export const Route = createFileRoute('/api/mobile/key')({
  server: {
    handlers: {
      GET: ({ request }) => mobile(request, async () => ({ key: (await libraryKey()).toString('base64') })),
    },
  },
})
