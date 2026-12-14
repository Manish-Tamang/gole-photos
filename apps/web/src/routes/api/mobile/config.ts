import { createFileRoute } from '@tanstack/react-router'
import { env } from '#/server/env.server'

export const Route = createFileRoute('/api/mobile/config')({
  server: {
    handlers: {
      GET: () =>
        Response.json({ googleClientId: env().GOOGLE_CLIENT_ID }, { headers: { 'Cache-Control': 'no-store' } }),
    },
  },
})
