import { createFileRoute } from '@tanstack/react-router'
import { mobile } from '#/server/mobile.server'

export const Route = createFileRoute('/api/mobile/me')({
  server: {
    handlers: {
      GET: ({ request }) => mobile(request, async ({ email, name, image }) => ({ email, name, image })),
    },
  },
})
