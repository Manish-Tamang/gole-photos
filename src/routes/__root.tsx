import type { ReactNode } from 'react'
import { createRootRoute, HeadContent, Link, Outlet, Scripts, type ErrorComponentProps } from '@tanstack/react-router'
import { AppShell } from '#/components/layout/app-shell'
import { Notice } from '#/components/ui/notice'
import { VaultProvider } from '#/hooks/use-vault'
import { errorMessage } from '#/lib/format'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'referrer', content: 'no-referrer' },
      { name: 'theme-color', content: '#f8fafd', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#1b1b1b', media: '(prefers-color-scheme: dark)' },
      { name: 'color-scheme', content: 'light dark' },
      { title: 'Gole Photos' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  shellComponent: RootDocument,
  component: () => (
    <VaultProvider>
      <Outlet />
    </VaultProvider>
  ),
  errorComponent: RootError,
  notFoundComponent: () => (
    <AppShell>
      <h1 className="text-2xl">Not found</h1>
      <Link to="/" className="mt-4 inline-block text-sm font-medium text-brand">
        Back to vault
      </Link>
    </AppShell>
  ),
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootError({ error }: ErrorComponentProps) {
  return (
    <AppShell>
      <div className="max-w-md">
        <h1 className="text-2xl">Something went wrong</h1>
        <div className="mt-4">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      </div>
    </AppShell>
  )
}
