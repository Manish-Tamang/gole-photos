import type { ReactNode } from 'react'
import { Brand } from './brand'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="flex h-16 items-center px-6">
        <Brand />
      </header>
      <main className="mx-4 mb-4 flex flex-1 items-start justify-center rounded-[28px] bg-panel px-6 py-16 sm:items-center">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  )
}
