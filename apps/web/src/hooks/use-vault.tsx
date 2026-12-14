import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from '@tanstack/react-router'
import { authClient } from '#/lib/auth-client'
import { deriveKeys, exportPassphraseMasterKey, importMasterKey } from '#/lib/crypto'
import type { KdfParams, Sealed } from '#/lib/protocol'
import { getVaultKey, moveVaultKey } from '#/server/functions/vault'
import { clearFullCache } from '#/lib/vault/full-cache'
import { clearStreams } from '#/lib/vault/stream'
import { clearThumbnailCache } from './use-thumbnail'

type MoveKeyInput = { passphrase: string; kdf: KdfParams; wrappedKey: Sealed }

type VaultContextValue = {
  masterKey: CryptoKey | null
  load: () => Promise<void>
  moveKey: (input: MoveKeyInput) => Promise<void>
  signOut: () => Promise<void>
  expire: () => void
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function VaultProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null)
  const pending = useRef<Promise<void> | null>(null)

  const load = useCallback(() => {
    pending.current ??= getVaultKey()
      .then(async ({ key }) => setMasterKey(await importMasterKey(key)))
      .finally(() => {
        pending.current = null
      })
    return pending.current
  }, [])

  const moveKey = useCallback(
    async ({ passphrase, kdf, wrappedKey }: MoveKeyInput) => {
      const { kek, authKey } = await deriveKeys(passphrase, kdf)
      const raw = await exportPassphraseMasterKey(wrappedKey, kek).catch(() => {
        throw new Error('Wrong passphrase')
      })
      await moveVaultKey({ data: { authKey, masterKey: raw } })
      setMasterKey(await importMasterKey(raw))
      await router.invalidate()
    },
    [router],
  )

  const reset = useCallback(async () => {
    clearThumbnailCache()
    clearFullCache()
    clearStreams()
    setMasterKey(null)
    await router.invalidate()
  }, [router])

  const signOut = useCallback(async () => {
    await authClient()
      .signOut()
      .catch(() => undefined)
    await reset()
  }, [reset])

  const expire = useCallback(() => {
    void reset()
  }, [reset])

  const value = useMemo(
    () => ({ masterKey, load, moveKey, signOut, expire }),
    [masterKey, load, moveKey, signOut, expire],
  )
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}

export function useVault(): VaultContextValue {
  const context = useContext(VaultContext)
  if (!context) throw new Error('useVault must be used inside VaultProvider')
  return context
}
