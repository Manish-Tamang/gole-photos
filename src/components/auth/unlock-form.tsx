import { useState, type FormEvent } from 'react'
import { useVault } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import type { KdfParams } from '#/lib/protocol'
import { Button } from '#/components/ui/button'
import { Field } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Notice } from '#/components/ui/notice'
import { AuthPanel } from './auth-panel'
import { RememberDevice } from './remember-device'

export function UnlockForm({ kdf }: { kdf: KdfParams }) {
  const { unlock } = useVault()
  const [passphrase, setPassphrase] = useState('')
  const [remember, setRemember] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await unlock({ passphrase, kdf, remember })
      setPassphrase('')
    } catch (err) {
      setError(errorMessage(err, 'Could not unlock'))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthPanel title="Unlock your vault" lead="Enter your passphrase. Keys are derived locally and kept in memory only.">
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field label="Passphrase">
          <Input
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
        </Field>
        <RememberDevice checked={remember} onChange={setRemember} />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button type="submit" loading={pending} className="justify-self-start">
          {pending ? 'Deriving keys' : 'Unlock'}
        </Button>
      </form>
    </AuthPanel>
  )
}
