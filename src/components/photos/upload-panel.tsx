import { useState } from 'react'
import { Icon } from '#/components/ui/icon'
import type { UploadTask } from '#/hooks/use-uploads'
import { cn } from '#/lib/cn'
import { IconButton } from '#/components/ui/icon-button'
import { Progress } from '#/components/ui/progress'
import { Spinner } from '#/components/ui/spinner'

type UploadPanelProps = { tasks: UploadTask[]; onRetry: () => void; onClear: () => void }

export function UploadPanel({ tasks, onRetry, onClear }: UploadPanelProps) {
  const [collapsed, setCollapsed] = useState(false)
  if (tasks.length === 0) return null

  const done = tasks.filter((task) => task.status === 'done').length
  const failed = tasks.filter((task) => task.status === 'failed').length
  const skipped = tasks.filter((task) => task.status === 'skipped').length
  const active = tasks.length - done - failed - skipped
  const overall = tasks.reduce((sum, task) => sum + task.progress, 0) / tasks.length

  const title = active
    ? `Encrypting ${done + failed + 1} of ${tasks.length - skipped}`
    : [`${done} uploaded`, failed ? `${failed} failed` : '', skipped ? `${skipped} already backed up` : '']
        .filter(Boolean)
        .join(', ')

  return (
    <section className="fixed bottom-4 left-4 z-30 w-80 overflow-hidden rounded-2xl bg-raised shadow-xl ring-1 ring-line">
      <header className="flex items-center gap-2 py-1.5 pr-1.5 pl-4">
        {active ? <Spinner className="size-4 text-brand" /> : <Icon name="check" className="size-4 text-success" />}
        <p className="flex-1 truncate text-sm font-medium">{title}</p>
        <IconButton label={collapsed ? 'Expand' : 'Collapse'} onClick={() => setCollapsed((value) => !value)}>
          <Icon name="keyboard_arrow_down" className={cn('size-4 transition-transform', collapsed && 'rotate-180')} />
        </IconButton>
        {active ? null : (
          <IconButton label="Dismiss" onClick={onClear}>
            <Icon name="close" className="size-4" />
          </IconButton>
        )}
      </header>
      {active ? (
        <div className="px-4 pb-2">
          <Progress value={overall} />
        </div>
      ) : null}
      {failed ? (
        <div className="flex items-center gap-2 px-4 pb-2 text-[13px]">
          <span className="flex-1 text-danger">
            {failed} failed
          </span>
          <button type="button" onClick={onRetry} className="rounded-full px-3 py-1 font-medium text-brand hover:bg-hover">
            Retry failed
          </button>
        </div>
      ) : null}
      {collapsed ? null : (
        <ul className="max-h-64 overflow-y-auto border-t border-line py-1">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-center gap-3 px-4 py-1.5 text-[13px]">
              <span className="min-w-0 flex-1" title={task.error ?? task.name}>
                <span className="block truncate">{task.name}</span>
                {task.status === 'failed' && task.error ? (
                  <span className="block truncate text-[12px] text-danger">{task.error}</span>
                ) : null}
              </span>
              {task.status === 'done' ? <Icon name="check" className="size-3.5 text-success" /> : null}
              {task.status === 'failed' ? <Icon name="error" className="size-3.5 text-danger" aria-label={task.error} /> : null}
              {task.status === 'uploading' ? (
                <span className="w-9 text-right text-muted tabular-nums">{Math.round(task.progress * 100)}%</span>
              ) : null}
              {task.status === 'queued' ? <span className="text-muted">Waiting</span> : null}
              {task.status === 'skipped' ? <span className="text-muted">Already backed up</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
