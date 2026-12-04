import { useEffect } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { AuthPanel } from '#/components/auth/auth-panel'
import { UnlockForm } from '#/components/auth/unlock-form'
import { AppShell } from '#/components/layout/app-shell'
import { PhotosApp } from '#/components/photos/photos-app'
import { Spinner } from '#/components/ui/spinner'
import { useVault } from '#/hooks/use-vault'
import { parseView, type View } from '#/lib/views'
import { getVaultStatus } from '#/server/functions/vault'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { view?: View } => {
    const view = parseView(search.view)
    return view === 'photos' ? {} : { view }
  },
  loader: () => getVaultStatus(),
  component: Home,
})

function Home() {
  const status = Route.useLoaderData()
  const { view = 'photos' } = Route.useSearch()
  const { phase, masterKey, restore } = useVault()
  const salt = status.initialized ? status.kdf.salt : null

  useEffect(() => {
    if (salt && phase === 'restoring') void restore(salt)
  }, [salt, phase, restore])

  if (!status.initialized) {
    return (
      <AppShell>
        <AuthPanel title="No vault yet" lead="Create one to start backing up encrypted photos to your Sanity dataset.">
          <Link
            to="/setup"
            className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-medium text-on-brand hover:bg-brand-strong"
          >
            Set up vault
          </Link>
        </AuthPanel>
      </AppShell>
    )
  }

  if (phase === 'unlocked' && masterKey) return <PhotosApp masterKey={masterKey} view={view} />

  if (phase === 'restoring') {
    return (
      <div className="grid min-h-dvh place-items-center bg-surface">
        <Spinner className="size-6 text-brand" />
      </div>
    )
  }

  return (
    <AppShell>
      <UnlockForm kdf={status.kdf} />
    </AppShell>
  )
}
