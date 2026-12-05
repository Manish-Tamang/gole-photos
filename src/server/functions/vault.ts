import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders, getRequestIP } from '@tanstack/react-start/server'
import { moveKeyInputSchema, type KdfParams, type Sealed, type VaultStatus } from '#/lib/protocol'
import { allowedUser } from '../auth.server'
import { hashAuthKey, safeEqual } from '../crypto.server'
import { HttpError, requireSession } from '../middleware'
import { authLimiter } from '../rate-limit.server'
import { ITEM_TYPE, sanity, VAULT_ID } from '../sanity.server'
import { hasVaultKey, libraryKey, opensItemKey, storeVaultKey } from '../vault-key.server'

type PassphraseVault = { kdf: KdfParams; wrappedKey: Sealed; authVerifier: string }

function passphraseVault(): Promise<PassphraseVault | null> {
  return sanity().fetch<PassphraseVault | null>(`*[_id == $id][0]{ kdf, wrappedKey, authVerifier }`, { id: VAULT_ID })
}

export const getVaultStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<VaultStatus> => {
  const user = await allowedUser(getRequestHeaders())
  if (!user) return { user: null }
  const profile = { email: user.email, name: user.name }
  if (await hasVaultKey()) return { user: profile, key: 'ready' }
  const vault = await passphraseVault()
  if (!vault) return { user: profile, key: 'ready' }
  return { user: profile, key: 'move', kdf: vault.kdf, wrappedKey: vault.wrappedKey }
})

export const getVaultKey = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .handler(async () => ({ key: (await libraryKey()).toString('base64') }))

export const moveVaultKey = createServerFn({ method: 'POST' })
  .middleware([requireSession])
  .validator(moveKeyInputSchema)
  .handler(async ({ data }) => {
    const limit = `move:${getRequestIP({ xForwardedFor: true }) ?? 'unknown'}`
    const { ok, retryAfter } = authLimiter.check(limit)
    if (!ok) throw new HttpError(429, `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} min.`)

    const vault = await passphraseVault()
    if (!vault || !safeEqual(hashAuthKey(data.authKey), vault.authVerifier)) {
      throw new HttpError(401, 'Wrong passphrase')
    }

    const masterKey = Buffer.from(data.masterKey, 'base64')
    const sample = await sanity().fetch<{ _id: string; key: Sealed } | null>(`*[_type == $type][0]{ _id, key }`, {
      type: ITEM_TYPE,
    })
    if (sample && !opensItemKey(masterKey, sample)) throw new HttpError(400, 'That key does not open your library')

    const stored = await storeVaultKey(masterKey)
    if (!stored.equals(masterKey)) throw new HttpError(409, 'A different key is already stored')
    authLimiter.reset(limit)
    return { ok: true as const }
  })
