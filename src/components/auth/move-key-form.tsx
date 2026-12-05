import { useState, type FormEvent } from 'react'
import { useVault } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import type { KdfParams, Sealed } from '#/lib/protocol'
import { Button } from '#/components/ui/button'
import { Field } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Notice } from '#/components/ui/notice'
import { AuthPanel } from './auth-panel'

export function MoveKeyForm({ kdf, wrappedKey }: { kdf: KdfParams; wrappedKey: Sealed }) {
  const { moveKey } = useVault()
  const [passphrase, setPassphrase] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await moveKey({ passphrase, kdf, wrappedKey })
      setPassphrase('')
    } catch (err) {
      setError(errorMessage(err, 'Could not move the key'))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthPanel
      title="One last passphrase"
      lead="Your library is still locked with your old passphrase. Enter it once and the key moves to your account, so Google sign-in opens it from now on."
    >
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
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button type="submit" loading={pending} className="justify-self-start">
          {pending ? 'Checking' : 'Move key'}
        </Button>
      </form>
    </AuthPanel>
  )
}
