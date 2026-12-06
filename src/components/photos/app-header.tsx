import { Icon } from '#/components/ui/icon'
import { Brand } from '#/components/layout/brand'
import { IconButton } from '#/components/ui/icon-button'
import { Menu } from '#/components/ui/menu'
import type { VaultUser } from '#/lib/protocol'
import { Avatar } from './avatar'
import { UploadButton } from './upload-button'

type AppHeaderProps = {
  user: VaultUser
  query: string
  onQuery: (value: string) => void
  onFiles: (files: File[]) => void
  onSignOut: () => void
}

export function AppHeader({ user, query, onQuery, onFiles, onSignOut }: AppHeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 pr-3 pl-4 lg:pl-6">
      <div className="shrink-0 lg:w-[248px]">
        <Brand />
      </div>
      <label className="relative ml-2 flex h-12 max-w-[720px] flex-1 items-center rounded-full bg-band transition-colors focus-within:bg-raised focus-within:shadow-lg lg:ml-0">
        <Icon name="search" className="pointer-events-none absolute left-4 size-5 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search by file name"
          aria-label="Search by file name"
          className="h-full w-full rounded-full bg-transparent pr-12 pl-13 text-base text-ink placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <IconButton label="Clear search" className="absolute right-1" onClick={() => onQuery('')}>
            <Icon name="close" className="size-5" />
          </IconButton>
        ) : null}
      </label>
      <div className="ml-auto flex items-center gap-1">
        <UploadButton onFiles={onFiles} />
        <Menu
          trigger={({ toggle }) => (
            <button
              type="button"
              aria-label={`Account: ${user.email}`}
              title={user.email}
              onClick={toggle}
              className="ml-1 grid size-10 place-items-center rounded-full hover:bg-hover"
            >
              <Avatar user={user} className="size-8" />
            </button>
          )}
          header={
            <div className="flex items-center gap-3 border-b border-line px-4 pt-2 pb-4">
              <Avatar user={user} className="size-9 shrink-0" />
              <div className="min-w-0">
                {user.name ? <p className="truncate text-sm text-ink">{user.name}</p> : null}
                <p className="truncate text-[13px] text-muted">{user.email}</p>
              </div>
            </div>
          }
          items={[{ label: 'Sign out', icon: <Icon name="logout" className="size-5" />, onSelect: onSignOut }]}
        />
      </div>
    </header>
  )
}
