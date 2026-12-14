import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { MoveKeyForm } from '#/components/auth/move-key-form'
import { SignIn } from '#/components/auth/sign-in'
import { AppShell } from '#/components/layout/app-shell'
import { PhotosApp } from '#/components/photos/photos-app'
import { Notice } from '#/components/ui/notice'
import { Spinner } from '#/components/ui/spinner'
import { useVault } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import { parseView, type View } from '#/lib/views'
import { getVaultStatus } from '#/server/functions/vault'

type HomeSearch = { view?: View; album?: string; error?: string }

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const view = parseView(search.view)
    const error = typeof search.error === 'string' ? search.error : undefined
    const album = view === 'album' && typeof search.album === 'string' ? search.album.slice(0, 80) : undefined
    return { ...(view === 'photos' ? {} : { view }), ...(album ? { album } : {}), ...(error ? { error } : {}) }
  },
  loader: () => getVaultStatus(),
  component: Home,
})

function Home() {
  const status = Route.useLoaderData()
  const { view = 'photos', album, error } = Route.useSearch()
  const { masterKey, load } = useVault()
  const [loadError, setLoadError] = useState<string | null>(null)
  const ready = status.user !== null && status.key === 'ready'

  useEffect(() => {
    if (!ready || masterKey) return
    setLoadError(null)
    load().catch((err: unknown) => setLoadError(errorMessage(err, 'Could not open the library')))
  }, [ready, masterKey, load])

  if (!status.user) {
    return (
      <AppShell>
        <SignIn rejected={Boolean(error)} />
      </AppShell>
    )
  }

  if (masterKey) return <PhotosApp masterKey={masterKey} user={status.user} view={view} album={album} />

  if (status.key === 'move') {
    return (
      <AppShell>
        <MoveKeyForm kdf={status.kdf} wrappedKey={status.wrappedKey} />
      </AppShell>
    )
  }

  if (loadError) {
    return (
      <AppShell>
        <Notice tone="danger">{loadError}</Notice>
      </AppShell>
    )
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-surface">
      <Spinner className="size-6 text-brand" />
    </div>
  )
}
