import { Icon } from '#/components/ui/icon'
import { Brand } from '#/components/layout/brand'
import { IconButton } from '#/components/ui/icon-button'
import { UploadButton } from './upload-button'

type AppHeaderProps = {
  query: string
  onQuery: (value: string) => void
  onFiles: (files: File[]) => void
  onLock: () => void
  remembered: boolean
}

export function AppHeader({ query, onQuery, onFiles, onLock, remembered }: AppHeaderProps) {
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
        <IconButton label={remembered ? 'Lock and forget this device' : 'Lock'} onClick={onLock}>
          <Icon name="lock" className="size-5" />
        </IconButton>
      </div>
    </header>
  )
}
