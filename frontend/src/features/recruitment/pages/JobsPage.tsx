import { Briefcase, Plus, SearchX } from 'lucide-react'
import { Link } from 'react-router'

import { DataTable, type Column } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { FilterDropdown } from '@/components/FilterDropdown'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { formatDate, formatNumber } from '@/lib/format'
import { useListState } from '@/lib/use-list-state'

import { useJobs } from '../api/jobs'
import { employmentTypeLabel } from '../pipeline'
import type { Job } from '../types'

const FILTERS = ['status'] as const
const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'CLOSED', label: 'Closed' },
]

const COLUMNS: Column<Job>[] = [
  {
    id: 'title',
    header: 'Job',
    sortKey: 'title',
    className: 'w-full max-w-0',
    cell: (job) => (
      <div className="min-w-0">
        <Link to={`/app/jobs/${job.id}`} className="block truncate font-medium text-foreground hover:text-primary hover:underline">
          {job.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">{[employmentTypeLabel(job.employmentType), job.location].filter(Boolean).join(' · ')}</p>
      </div>
    ),
  },
  { id: 'status', header: 'Status', sortKey: 'status', cell: (job) => <StatusBadge status={job.status} /> },
  {
    id: 'applications',
    header: 'Applications',
    align: 'right',
    cell: (job) =>
      job.applicationCount > 0 ? (
        <Link to={`/app/applications?view=list&jobId=${job.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
          {formatNumber(job.applicationCount)}
        </Link>
      ) : (
        <span className="text-subtle">0</span>
      ),
  },
  {
    id: 'published',
    header: 'Published',
    sortKey: 'publishedAt',
    hideBelow: 'md',
    cell: (job) => <span className="whitespace-nowrap text-muted-foreground">{job.publishedAt ? formatDate(job.publishedAt) : 'Not yet'}</span>,
  },
  {
    id: 'created',
    header: 'Created',
    sortKey: 'createdAt',
    hideBelow: 'lg',
    cell: (job) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(job.createdAt)}</span>,
  },
]

/** HR admins and recruiters: the company's jobs in every state, newest first. */
export default function JobsPage() {
  const list = useListState({ defaultSort: { key: 'createdAt', direction: 'desc' }, filters: FILTERS })
  const jobs = useJobs({ page: list.page, sort: list.sort, query: list.query, status: list.filters.status })
  const total = jobs.data?.totalElements

  const newJob = (
    <Button asChild>
      <Link to="/app/jobs/new">
        <Plus aria-hidden="true" />
        New job
      </Link>
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Jobs"
        description={total === undefined ? 'Openings at your company.' : `${formatNumber(total)} ${list.isFiltered ? 'matching' : total === 1 ? 'job' : 'jobs'}.`}
        actions={newJob}
      />

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput value={list.query} onChange={list.setQuery} placeholder="Search job titles" />
          <FilterDropdown label="Status" value={list.filters.status} onChange={(value) => list.setFilter('status', value)} options={STATUS_OPTIONS} />
          {list.isFiltered && (
            <Button variant="ghost" size="sm" onClick={list.clearFilters} className="sm:ml-auto">
              Clear filters
            </Button>
          )}
        </div>

        <div className={jobs.isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <DataTable
            label="Jobs"
            columns={COLUMNS}
            rows={jobs.data?.content}
            rowKey={(job) => job.id}
            loading={jobs.isPending}
            error={jobs.error}
            onRetry={() => jobs.refetch()}
            sort={list.sort}
            onSortChange={list.setSort}
            page={jobs.data}
            onPageChange={list.setPage}
            empty={
              list.isFiltered ? (
                <EmptyState
                  icon={SearchX}
                  title="No jobs match"
                  description="Try another title, or clear the filters."
                  action={
                    <Button variant="outline" size="sm" onClick={list.clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Briefcase}
                  title="No jobs yet"
                  description="Create a job as a draft, then publish it to the job board when it's ready for applicants."
                  action={newJob}
                />
              )
            }
          />
        </div>
      </section>
    </>
  )
}
