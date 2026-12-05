import { createMiddleware } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { SESSION_EXPIRED } from '#/lib/protocol'
import { allowedUser } from './auth.server'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export const requireSession = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const user = await allowedUser(getRequestHeaders())
  if (!user) throw new HttpError(401, SESSION_EXPIRED)
  return next({ context: { user } })
})
