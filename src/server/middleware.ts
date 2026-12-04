import { createMiddleware } from '@tanstack/react-start'
import { SESSION_EXPIRED } from '#/lib/protocol'
import { readSession } from './session.server'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export const requireSession = createMiddleware({ type: 'function' }).server(({ next }) => {
  const session = readSession()
  if (!session) throw new HttpError(401, SESSION_EXPIRED)
  return next({ context: { session } })
})
