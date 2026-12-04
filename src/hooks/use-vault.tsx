import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { createKdfParams, createMasterKey, deriveKeys, unwrapMasterKey } from '#/lib/crypto'
import { clearDeviceKey, loadDeviceKey, saveDeviceKey } from '#/lib/device-key'
import type { KdfParams } from '#/lib/protocol'
import { lockVault, resumeSession, setupVault, unlockVault } from '#/server/functions/vault'
import { useIdleTimeout } from './use-idle-timeout'
import { clearThumbnailCache } from './use-thumbnail'

const IDLE_LOCK_MS = 15 * 60 * 1000

type Phase = 'restoring' | 'locked' | 'unlocked'

type VaultContextValue = {
  phase: Phase
  masterKey: CryptoKey | null
  remembered: boolean
  restore: (salt: string) => Promise<void>
  setup: (input: { setupToken: string; passphrase: string; remember: boolean }) => Promise<void>
  unlock: (input: { passphrase: string; kdf: KdfParams; remember: boolean }) => Promise<void>
  lock: () => Promise<void>
  expire: () => void
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function VaultProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('restoring')
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null)
  const [remembered, setRemembered] = useState(false)
  const restoring = useRef(false)

  const open = useCallback(async (key: CryptoKey, salt: string, remember: boolean) => {
    if (remember) await saveDeviceKey({ salt, key })
    else await clearDeviceKey()
    setMasterKey(key)
    setRemembered(remember)
    setPhase('unlocked')
  }, [])

  const close = useCallback(() => {
    clearThumbnailCache()
    setMasterKey(null)
    setRemembered(false)
    setPhase('locked')
  }, [])

  const restore = useCallback<VaultContextValue['restore']>(
    async (salt) => {
      if (restoring.current) return
      restoring.current = true
      try {
        const stored = await loadDeviceKey()
        if (!stored || stored.salt !== salt) {
          await clearDeviceKey()
          setPhase((current) => (current === 'restoring' ? 'locked' : current))
          return
        }
        await resumeSession()
        setMasterKey(stored.key)
        setRemembered(true)
        setPhase('unlocked')
      } catch {
        await clearDeviceKey()
        setPhase((current) => (current === 'restoring' ? 'locked' : current))
      }
    },
    [],
  )

  const setup = useCallback<VaultContextValue['setup']>(
    async ({ setupToken, passphrase, remember }) => {
      const kdf = createKdfParams()
      const { kek, authKey } = await deriveKeys(passphrase, kdf)
      const { masterKey, wrappedKey } = await createMasterKey(kek)
      await setupVault({ data: { setupToken, authKey, kdf, wrappedKey, remember } })
      await open(masterKey, kdf.salt, remember)
    },
    [open],
  )

  const unlock = useCallback<VaultContextValue['unlock']>(
    async ({ passphrase, kdf, remember }) => {
      const { kek, authKey } = await deriveKeys(passphrase, kdf)
      const { wrappedKey } = await unlockVault({ data: { authKey, remember } })
      await open(await unwrapMasterKey(wrappedKey, kek), kdf.salt, remember)
    },
    [open],
  )

  const lock = useCallback(async () => {
    close()
    await clearDeviceKey()
    await lockVault().catch(() => undefined)
  }, [close])

  const expire = useCallback(() => {
    close()
    void clearDeviceKey()
  }, [close])

  useIdleTimeout(IDLE_LOCK_MS, masterKey && !remembered ? lock : null)

  const value = useMemo(
    () => ({ phase, masterKey, remembered, restore, setup, unlock, lock, expire }),
    [phase, masterKey, remembered, restore, setup, unlock, lock, expire],
  )
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}

export function useVault(): VaultContextValue {
  const context = useContext(VaultContext)
  if (!context) throw new Error('useVault must be used inside VaultProvider')
  return context
}
