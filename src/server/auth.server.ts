import '@tanstack/react-start/server-only'
import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { bearer } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from './db.server'
import { env } from './env.server'

const NOT_ALLOWED = 'This Google account is not allowed'

export function isAllowedEmail(email: string): boolean {
  return env().ALLOWED_EMAILS.includes(email.toLowerCase())
}

function createAuth() {
  const config = env()
  return betterAuth({
    appName: 'Gole Photos',
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    database: db(),
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: config.GOOGLE_CLIENT_ID,
        clientSecret: config.GOOGLE_CLIENT_SECRET,
        prompt: 'select_account',
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    onAPIError: { errorURL: '/' },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!user.emailVerified || !isAllowedEmail(user.email)) {
              throw new APIError('FORBIDDEN', { message: NOT_ALLOWED })
            }
          },
        },
      },
    },
    plugins: [bearer({ requireSignature: true }), tanstackStartCookies()],
  })
}

let instance: ReturnType<typeof createAuth> | undefined

export function auth() {
  instance ??= createAuth()
  return instance
}

export type AllowedUser = { id: string; email: string; name: string; image: string | null }

function profileImage(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.endsWith('.googleusercontent.com') ? url.href : null
  } catch {
    return null
  }
}

export async function allowedUser(headers: Headers): Promise<AllowedUser | null> {
  const session = await auth().api.getSession({ headers })
  if (!session) return null
  const { id, email, name, emailVerified, image } = session.user
  if (!emailVerified || !isAllowedEmail(email)) return null
  return { id, email, name, image: profileImage(image) }
}
