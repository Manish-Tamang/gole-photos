import { createServerFn } from '@tanstack/react-start'
import { getRequestIP } from '@tanstack/react-start/server'
import { FORMAT_VERSION, setupInputSchema, unlockInputSchema, type KdfParams, type Sealed, type VaultStatus } from '#/lib/protocol'
import { hashAuthKey, safeEqual } from '../crypto.server'
import { env } from '../env.server'
import { HttpError, requireSession } from '../middleware'
import { authLimiter } from '../rate-limit.server'
import { sanity, VAULT_ID, VAULT_TYPE } from '../sanity.server'
import { endSession, readSession, startSession } from '../session.server'

type VaultDocument = { kdf: KdfParams; wrappedKey: Sealed; authVerifier: string }

function clientKey(scope: string): string {
  return `${scope}:${getRequestIP({ xForwardedFor: true }) ?? 'unknown'}`
}

function throttle(scope: string): string {
  const key = clientKey(scope)
  const { ok, retryAfter } = authLimiter.check(key)
  if (!ok) throw new HttpError(429, `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} min.`)
  return key
}

export const getVaultStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<VaultStatus> => {
  const vault = await sanity().fetch<{ kdf: KdfParams } | null>(`*[_id == $id][0]{ kdf }`, { id: VAULT_ID })
  if (!vault) return { initialized: false }
  return { initialized: true, kdf: vault.kdf, authenticated: readSession() !== null }
})

export const setupVault = createServerFn({ method: 'POST' })
  .validator(setupInputSchema)
  .handler(async ({ data }) => {
    const key = throttle('setup')
    if (!safeEqual(data.setupToken, env().SETUP_TOKEN)) throw new HttpError(403, 'Invalid setup token')

    try {
      await sanity().create({
        _id: VAULT_ID,
        _type: VAULT_TYPE,
        version: FORMAT_VERSION,
        kdf: data.kdf,
        wrappedKey: data.wrappedKey,
        authVerifier: hashAuthKey(data.authKey),
      })
    } catch {
      throw new HttpError(409, 'A vault already exists')
    }

    authLimiter.reset(key)
    startSession({ remember: data.remember })
    return { ok: true as const }
  })

export const unlockVault = createServerFn({ method: 'POST' })
  .validator(unlockInputSchema)
  .handler(async ({ data }) => {
    const key = throttle('unlock')
    const vault = await sanity().fetch<VaultDocument | null>(`*[_id == $id][0]{ kdf, wrappedKey, authVerifier }`, {
      id: VAULT_ID,
    })
    if (!vault || !safeEqual(hashAuthKey(data.authKey), vault.authVerifier)) {
      throw new HttpError(401, 'Wrong passphrase')
    }

    authLimiter.reset(key)
    startSession({ remember: data.remember })
    return { wrappedKey: vault.wrappedKey }
  })

export const resumeSession = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .handler(async ({ context }) => {
    startSession({ remember: context.session.remember })
    return { ok: true as const }
  })

export const lockVault = createServerFn({ method: 'POST' }).handler(async () => {
  endSession()
  return { ok: true as const }
})
