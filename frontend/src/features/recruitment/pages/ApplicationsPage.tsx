import { FileStack, RefreshCw, SearchX } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { EmptyState } from '@/components/EmptyState'
import { FilterDropdown } from '@/components/FilterDropdown'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { SegmentedControl } from '@/components/SegmentedControl'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatNumber, formatRelative, humanise } from '@/lib/format'
import { errorMessage } from '@/lib/problem'
import { useListState } from '@/lib/use-list-state'
import { cn } from '@/lib/utils'

import { useApplications, usePipelineBoard } from '../api/applications'
import { useJobOptions } from '../api/jobs'
import { ApplicationsTable } from '../components/ApplicationsTable'
import { MoveMenu } from '../components/StatusMoves'
import { PIPELINE } from '../pipeline'
import type { Application, ApplicationStatus } from '../types'

const FILTERS = ['jobId', 'status'] as const
type View = 'board' | 'list'
const VIEWS = [
  { value: 'board' as const, label: 'Board' },
  { value: 'list' as const, label: 'List' },
]
const STATUS_OPTIONS = PIPELINE.map((status) => ({ value: status, label: humanise(status) }))

/**
 * /app/applications: the recruitment pipeline. The board shows the latest 50 per stage; the list
 * view pages through everything. View, job, search and status live in the URL.
 */
export default function ApplicationsPage() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'list' ? 'list' : 'board'
  const list = useListState({ defaultSort: { key: 'updatedAt', direction: 'desc' }, filters: FILTERS })
  const jobs = useJobOptions()

  const setView = (next: View) =>
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous)
        if (next === 'list') updated.set('view', 'list')
        else {
          updated.delete('view')
          updated.delete('status') // the board shows every stage
        }
        updated.delete('page')
        return updated
      },
      { replace: true },
    )

  const jobTitle = jobs.data?.find((job) => job.id === list.filters.jobId)?.title
  const filtered = Boolean(list.query || list.filters.jobId || (view === 'list' && list.filters.status))

  return (
    <>
      <PageHeader
        title="Applications"
        description={jobTitle ? `The pipeline for ${jobTitle}.` : 'Every candidate in your pipeline, by stage.'}
        actions={<SegmentedControl label="View" options={VIEWS} value={view} onChange={setView} />}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={list.query} onChange={list.setQuery} placeholder="Search candidate, email or job" />
        <FilterDropdown
          label="Job"
          allLabel="All jobs"
          value={list.filters.jobId}
          onChange={(value) => list.setFilter('jobId', value)}
          options={(jobs.data ?? []).map((job) => ({ value: job.id, label: job.title }))}
        />
        {view === 'list' && (
          <FilterDropdown label="Status" value={list.filters.status} onChange={(value) => list.setFilter('status', value)} options={STATUS_OPTIONS} />
        )}
        {filtered && (
          <Button variant="ghost" size="sm" onClick={list.clearFilters} className="sm:ml-auto">
            Clear filters
          </Button>
        )}
      </div>

      {view === 'board' ? (
        <Board query={list.query} jobId={list.filters.jobId} showJob={!list.filters.jobId} filtered={filtered} onClear={list.clearFilters} />
      ) : (
        <ListView list={list} filtered={filtered} />
      )}
    </>
  )
}

function Board({ query, jobId, showJob, filtered, onClear }: { query: string; jobId: string; showJob: boolean; filtered: boolean; onClear: () => void }) {
  const columns = usePipelineBoard({ query, jobId })
  const loaded = columns.every((column) => column.data)
  const empty = loaded && columns.every((column) => column.data?.totalElements === 0)

  if (empty) {
    return (
      <div className="rounded-xl border border-border bg-card">
        {filtered ? (
          <EmptyState
            icon={SearchX}
            title="No applications match"
            description="Try another name, email or job, or clear the filters."
            action={
              <Button variant="outline" size="sm" onClick={onClear}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={FileStack}
            title="No applications yet"
            description="Publish a job so candidates can apply, or add a candidate from a resume on the job's page."
            action={
              <Button asChild size="sm">
                <Link to="/app/jobs">Go to jobs</Link>
              </Button>
            }
          />
        )}
      </div>
    )
  }

  return (
    // Six fixed-width stages scroll sideways on narrow screens instead of squashing the cards.
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="grid min-w-max auto-cols-[272px] grid-flow-col gap-4">
        {PIPELINE.map((status, index) => {
          const column = columns[index]
          return (
            <BoardColumn
              key={status}
              status={status}
              applications={column.data?.content}
              total={column.data?.totalElements}
              loading={column.isPending}
              refreshing={column.isPlaceholderData}
              error={column.error}
              onRetry={() => column.refetch()}
              showJob={showJob}
            />
          )
        })}
      </div>
    </div>
  )
}

interface BoardColumnProps {
  status: ApplicationStatus
  applications: Application[] | undefined
  total: number | undefined
  loading: boolean
  refreshing: boolean
  error: unknown
  onRetry: () => void
  showJob: boolean
}

function BoardColumn({ status, applications, total, loading, refreshing, error, onRetry, showJob }: BoardColumnProps) {
  const headingId = `stage-${status}`
  const hidden = total !== undefined && applications ? total - applications.length : 0
  const [params] = useSearchParams()
  const listLink = new URLSearchParams(params)
  listLink.set('view', 'list')
  listLink.set('status', status)

  return (
    <section aria-labelledby={headingId} className="flex max-h-[calc(100dvh-16rem)] min-h-64 flex-col rounded-xl border border-border bg-muted/50">
      <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <h2 id={headingId}>
          <StatusBadge status={status} />
        </h2>
        <span className="text-xs font-medium text-muted-foreground tabular-nums" aria-label={total === undefined ? undefined : `${total} applications`}>
          {total === undefined ? '' : formatNumber(total)}
        </span>
      </header>

      <div className={cn('flex-1 space-y-2 overflow-y-auto px-2 pb-2 transition-opacity', refreshing && 'opacity-60')}>
        {loading ? (
          <div role="status" aria-label="Loading" className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[86px] w-full rounded-lg bg-card" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="rounded-lg bg-card p-3 text-center text-xs text-muted-foreground">
            <p>{errorMessage(error)}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : applications?.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-subtle">No one here</p>
        ) : (
          <ul className="space-y-2">
            {applications?.map((application) => (
              <li key={application.id}>
                <ApplicationCard application={application} showJob={showJob} />
              </li>
            ))}
          </ul>
        )}
        {hidden > 0 && (
          <Link to={`/app/applications?${listLink.toString()}`} className="block rounded-lg px-2 py-2 text-center text-xs font-medium text-primary hover:bg-card hover:underline">
            {formatNumber(hidden)} more in the list view
          </Link>
        )}
      </div>
    </section>
  )
}

function ApplicationCard({ application, showJob }: { application: Application; showJob: boolean }) {
  return (
    <article className="rounded-lg border border-border bg-card p-3 transition-colors duration-150 hover:border-border-strong">
      <Link to={`/app/applications/${application.id}`} className="block truncate text-sm font-medium text-foreground hover:text-primary hover:underline">
        {application.candidateName}
      </Link>
      {showJob && <p className="mt-0.5 truncate text-xs text-muted-foreground">{application.jobTitle}</p>}
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="truncate text-xs text-subtle">
          {application.source === 'RECRUITER' ? 'Added · ' : ''}
          <time dateTime={application.updatedAt}>{formatRelative(application.updatedAt)}</time>
        </p>
        <MoveMenu application={application} />
      </div>
    </article>
  )
}

function ListView({ list, filtered }: { list: ReturnType<typeof useListState<(typeof FILTERS)[number]>>; filtered: boolean }) {
  const applications = useApplications({
    page: list.page,
    sort: list.sort,
    query: list.query,
    status: list.filters.status,
    jobId: list.filters.jobId,
  })

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <ApplicationsTable
        data={applications.data}
        loading={applications.isPending}
        refreshing={applications.isPlaceholderData}
        error={applications.error}
        onRetry={() => applications.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        onPageChange={list.setPage}
        empty={
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="No applications match"
              description="Try another name, email or job, or clear the filters."
              action={
                <Button variant="outline" size="sm" onClick={list.clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState icon={FileStack} title="No applications yet" description="Publish a job so candidates can apply, or add a candidate from a resume on the job's page." />
          )
        }
      />
    </section>
  )
}
