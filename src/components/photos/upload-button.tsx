import { useEffect, useRef, type ChangeEvent } from 'react'
import { FolderUp, ImageUp, Plus } from 'lucide-react'
import { IconButton } from '#/components/ui/icon-button'
import { Menu } from '#/components/ui/menu'

export function UploadButton({ onFiles }: { onFiles: (files: File[]) => void }) {
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (folder.current) folder.current.webkitdirectory = true
  }, [])

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    if (selected.length) onFiles(selected)
    event.target.value = ''
  }

  return (
    <>
      <Menu
        trigger={({ toggle }) => (
          <IconButton label="Upload" onClick={toggle}>
            <Plus className="size-6" />
          </IconButton>
        )}
        items={[
          { label: 'Photos & videos', icon: <ImageUp className="size-5" />, onSelect: () => files.current?.click() },
          { label: 'Folder', icon: <FolderUp className="size-5" />, onSelect: () => folder.current?.click() },
        ]}
      />
      <input ref={files} type="file" accept="image/*,video/*" multiple className="sr-only" tabIndex={-1} onChange={pick} />
      <input ref={folder} type="file" multiple className="sr-only" tabIndex={-1} onChange={pick} />
    </>
  )
}
