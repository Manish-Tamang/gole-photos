import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { contentSecurityPolicy, staticSecurityHeaders } from '#/server/security.server'
import { uploadUrl } from '#/server/upload-ticket.server'

const csrfMiddleware = createCsrfMiddleware({
  filter: ({ request }) => request.method !== 'GET' && request.method !== 'HEAD' && request.headers.has('cookie'),
})

function withHeaders(response: Response, headers: Record<string, string>): Response {
  try {
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value)
    return response
  } catch {
    const copy = new Response(response.body, response)
    for (const [name, value] of Object.entries(headers)) copy.headers.set(name, value)
    return copy
  }
}

const securityHeadersMiddleware = createMiddleware().server(async ({ next }) => {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
  const result = await next({ context: { nonce } })
  const headers: Record<string, string> = {}
  if (process.env.NODE_ENV === 'production') {
    const upload = uploadUrl()
    headers['Content-Security-Policy'] = contentSecurityPolicy(nonce, 'https://cdn.sanity.io', upload ? new URL(upload).origin : null)
    Object.assign(headers, staticSecurityHeaders)
  }
  if (!result.response.headers.has('Cache-Control')) headers['Cache-Control'] = 'no-store'
  return { ...result, response: withHeaders(result.response, headers) }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, securityHeadersMiddleware],
}))
