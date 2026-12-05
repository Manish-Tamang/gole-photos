import { createAuthClient } from 'better-auth/react'

let client: ReturnType<typeof createAuthClient> | undefined

export function authClient() {
  client ??= createAuthClient()
  return client
}
