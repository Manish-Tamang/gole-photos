import '@tanstack/react-start/server-only'
import { z } from 'zod'

const schema = z.object({
  SANITY_PROJECT_ID: z.string().regex(/^[a-z0-9]+$/),
  SANITY_DATASET: z.string().regex(/^[a-z0-9_-]+$/),
  SANITY_API_VERSION: z.string().default('2026-03-01'),
  SANITY_API_TOKEN: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  SETUP_TOKEN: z.string().min(16),
  NODE_ENV: z.string().default('development'),
})

let cached: z.infer<typeof schema> | undefined

export function env() {
  if (cached) return cached
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const keys = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Invalid server environment: ${keys}`)
  }
  cached = parsed.data
  return cached
}

export const isProduction = () => env().NODE_ENV === 'production'
