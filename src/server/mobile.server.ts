import '@tanstack/react-start/server-only'
import { z } from 'zod'
import { SESSION_EXPIRED } from '#/lib/protocol'
import { allowedUser, type AllowedUser } from './auth.server'
import { HttpError } from './middleware'

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function mobile(request: Request, run: (user: AllowedUser) => Promise<unknown>): Promise<Response> {
  try {
    const user = await allowedUser(request.headers)
    if (!user) return json({ error: SESSION_EXPIRED }, 401)
    return json(await run(user))
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status)
    if (error instanceof z.ZodError) return json({ error: 'Invalid request' }, 400)
    console.error(error)
    return json({ error: 'Server error' }, 500)
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const value: unknown = await request.json().catch(() => {
    throw new HttpError(400, 'Invalid JSON')
  })
  return schema.parse(value)
}
