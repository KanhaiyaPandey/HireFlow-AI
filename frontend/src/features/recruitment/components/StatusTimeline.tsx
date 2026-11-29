import { ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { StatusBadge } from '@/components/StatusBadge'
import { formatRelative } from '@/lib/format'
import { errorMessage } from '@/lib/problem'

import { useApplicationHistory } from '../api/applications'

/** Every status change, oldest first, with who made it and why. */
export function StatusTimeline({ applicationId }: { applicationId: string }) {
  const history = useApplicationHistory(applicationId)

  if (history.isPending) return <LoadingSkeleton lines={4} />
  if (history.isError) return <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} className="py-6" />

  return (
    <ol className="relative space-y-5">
      {history.data.map((entry, index) => (
        <li key={entry.id} className="relative flex gap-3">
          {/* The rail between steps; the last step has none. */}
          {index < history.data.length - 1 && <span aria-hidden="true" className="absolute top-5 bottom-[-1.25rem] left-[5px] w-px bg-border" />}
          <span aria-hidden="true" className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-card bg-border-strong ring-1 ring-border" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={entry.newStatus} />
              <span className="text-xs text-muted-foreground">
                <time dateTime={entry.createdAt} title={new Date(entry.createdAt).toLocaleString()}>
                  {formatRelative(entry.createdAt)}
                </time>
                {entry.changedByName && <> · {entry.oldStatus === null ? 'submitted by' : 'by'} {entry.changedByName}</>}
              </span>
            </div>
            {entry.reason && <p className="mt-1.5 text-sm break-words whitespace-pre-line text-foreground">{entry.reason}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}
