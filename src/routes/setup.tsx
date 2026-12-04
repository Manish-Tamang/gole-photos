import { createFileRoute, redirect } from '@tanstack/react-router'
import { SetupForm } from '#/components/auth/setup-form'
import { AppShell } from '#/components/layout/app-shell'
import { getVaultStatus } from '#/server/functions/vault'

export const Route = createFileRoute('/setup')({
  loader: async () => {
    const status = await getVaultStatus()
    if (status.initialized) throw redirect({ to: '/' })
    return status
  },
  component: () => (
    <AppShell>
      <SetupForm />
    </AppShell>
  ),
})
