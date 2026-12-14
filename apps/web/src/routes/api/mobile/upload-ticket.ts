import { createFileRoute } from '@tanstack/react-router'
import { mobile } from '#/server/mobile.server'
import { issueUploadTicket } from '#/server/upload-ticket.server'

export const Route = createFileRoute('/api/mobile/upload-ticket')({
  server: {
    handlers: {
      GET: ({ request }) => mobile(request, async () => issueUploadTicket()),
    },
  },
})
