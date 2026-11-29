import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { DataTable, type Column } from '@/components/DataTable'
import { StatusBadge } from '@/components/StatusBadge'
import { formatDate, formatRelative } from '@/lib/format'
import type { Page, SortState } from '@/lib/types'

import type { Application } from '../types'

function columns(show: { candidate: boolean; job: boolean }): Column<Application>[] {
  return [
    ...(show.candidate
      ? [
          {
            id: 'candidate',
            header: 'Candidate',
            sortKey: 'candidateName',
            className: 'w-full max-w-0',
            cell: (a: Application) => (
              <div className="min-w-0">
                <Link to={`/app/applications/${a.id}`} className="block truncate font-medium text-foreground hover:text-primary hover:underline">
                  {a.candidateName}
                </Link>
                <p className="truncate text-xs text-muted-foreground">{a.candidateEmail}</p>
              </div>
            ),
          },
        ]
      : []),
    ...(show.job
      ? [
          {
            id: 'job',
            header: 'Job',
            sortKey: 'jobTitle',
            className: show.candidate ? undefined : 'w-full max-w-0',
            hideBelow: show.candidate ? ('md' as const) : undefined,
            cell: (a: Application) =>
              show.candidate ? (
                <Link to={`/app/jobs/${a.jobId}`} className="whitespace-nowrap text-muted-foreground hover:text-primary hover:underline">
                  {a.jobTitle}
                </Link>
              ) : (
                <Link to={`/app/applications/${a.id}`} className="block truncate font-medium text-foreground hover:text-primary hover:underline">
                  {a.jobTitle}
                </Link>
              ),
          },
        ]
      : []),
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (a) => <StatusBadge status={a.status} />,
    },
    {
      id: 'source',
      header: 'Source',
      hideBelow: 'lg',
      cell: (a) => <span className="whitespace-nowrap text-muted-foreground">{a.source === 'RECRUITER' ? 'Added by recruiter' : 'Applied'}</span>,
    },
    {
      id: 'applied',
      header: 'Applied',
      sortKey: 'appliedAt',
      hideBelow: 'sm',
      cell: (a) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(a.appliedAt)}</span>,
    },
    {
      id: 'updated',
      header: 'Last change',
      sortKey: 'updatedAt',
      hideBelow: 'lg',
      cell: (a) => <span className="whitespace-nowrap text-muted-foreground">{formatRelative(a.updatedAt)}</span>,
    },
  ]
}

interface ApplicationsTableProps {
  data: Page<Application> | undefined
  loading: boolean
  refreshing?: boolean
  error: unknown
  onRetry: () => void
  sort: SortState
  onSortChange: (sort: SortState) => void
  onPageChange: (page: number) => void
  empty: ReactNode
  /** Hide the candidate column on a candidate's own page, the job column on a job's page. */
  showCandidate?: boolean
  showJob?: boolean
}

/** Applications as a sortable, paged table: the pipeline's list view, a job's applicants, a candidate's history. */
export function ApplicationsTable({ data, loading, refreshing, showCandidate = true, showJob = true, ...props }: ApplicationsTableProps) {
  return (
    <div className={refreshing ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <DataTable
        label="Applications"
        columns={columns({ candidate: showCandidate, job: showJob })}
        rows={data?.content}
        rowKey={(a) => a.id}
        loading={loading}
        page={data}
        {...props}
      />
    </div>
  )
}
