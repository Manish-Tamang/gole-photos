import '@tanstack/react-start/server-only'

type Bucket = { count: number; resetAt: number }

function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const buckets = new Map<string, Bucket>()

  return {
    check(key: string): { ok: boolean; retryAfter: number } {
      const now = Date.now()
      if (buckets.size > 10_000) {
        for (const [k, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(k)
      }
      const bucket = buckets.get(key)
      if (!bucket || bucket.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs })
        return { ok: true, retryAfter: 0 }
      }
      bucket.count++
      return { ok: bucket.count <= limit, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) }
    },
    reset(key: string) {
      buckets.delete(key)
    },
  }
}

export const authLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 })
