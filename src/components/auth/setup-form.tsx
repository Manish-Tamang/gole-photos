import { useState, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useVault } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import { MIN_PASSPHRASE_LENGTH } from '#/lib/protocol'
import { Button } from '#/components/ui/button'
import { Field } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Notice } from '#/components/ui/notice'
import { AuthPanel } from './auth-panel'
import { RememberDevice } from './remember-device'

export function SetupForm() {
  const { setup } = useVault()
  const navigate = useNavigate()
  const [setupToken, setSetupToken] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [confirm, setConfirm] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [remember, setRemember] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tooShort = passphrase.length > 0 && passphrase.length < MIN_PASSPHRASE_LENGTH
  const mismatch = confirm.length > 0 && confirm !== passphrase
  const valid = passphrase.length >= MIN_PASSPHRASE_LENGTH && confirm === passphrase && acknowledged && setupToken

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    setPending(true)
    setError(null)
    try {
      await setup({ setupToken, passphrase, remember })
      await navigate({ to: '/', replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Could not create the vault'))
      setPending(false)
    }
  }

  return (
    <AuthPanel
      title="Create your vault"
      lead="Pick a long passphrase. It encrypts every file and cannot be recovered or reset by anyone."
    >
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field label="Setup token" hint="The SETUP_TOKEN value from your server environment.">
          <Input
            type="password"
            autoComplete="off"
            required
            value={setupToken}
            onChange={(event) => setSetupToken(event.target.value)}
          />
        </Field>
        <Field label="Passphrase" hint={`At least ${MIN_PASSPHRASE_LENGTH} characters. A few random words work well.`}>
          <Input
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSPHRASE_LENGTH}
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
        </Field>
        <Field label="Confirm passphrase">
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        <label className="flex items-start gap-2.5 text-[13px] text-muted">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-0.5 size-4 accent-(--brand)"
          />
          I understand that losing this passphrase means losing access to every file.
        </label>
        <RememberDevice checked={remember} onChange={setRemember} />
        {tooShort ? <Notice tone="warning">Passphrase is too short.</Notice> : null}
        {mismatch ? <Notice tone="warning">Passphrases do not match.</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button type="submit" loading={pending} disabled={!valid} className="justify-self-start">
          {pending ? 'Creating vault' : 'Create vault'}
        </Button>
      </form>
    </AuthPanel>
  )
}
