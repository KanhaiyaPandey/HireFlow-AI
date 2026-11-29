import { SearchX, UsersRound } from 'lucide-react'
import { Link } from 'react-router'

import { DataTable, type Column } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { formatDate, formatNumber, initials } from '@/lib/format'
import { useListState } from '@/lib/use-list-state'

import { useCandidates } from '../api/candidates'
import type { Candidate } from '../types'

const COLUMNS: Column<Candidate>[] = [
  {
    id: 'name',
    header: 'Candidate',
    sortKey: 'name',
    className: 'w-full max-w-0',
    cell: (candidate) => (
      <div className="flex min-w-0 items-center gap-3">
        <Avatar className="size-8 shrink-0">
          <AvatarFallback className="bg-accent text-xs font-semibold text-primary">{initials(candidate.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <Link to={`/app/candidates/${candidate.id}`} className="block truncate font-medium text-foreground hover:text-primary hover:underline">
            {candidate.name}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{candidate.email}</p>
        </div>
      </div>
    ),
  },
  {
    id: 'location',
    header: 'Location',
    hideBelow: 'md',
    cell: (candidate) => <span className="whitespace-nowrap text-muted-foreground">{candidate.location ?? '—'}</span>,
  },
  {
    id: 'account',
    header: 'Profile',
    hideBelow: 'sm',
    cell: (candidate) => (
      <span className="whitespace-nowrap text-muted-foreground">{candidate.hasAccount ? 'Signed up' : 'Added from resume'}</span>
    ),
  },
  {
    id: 'created',
    header: 'First seen',
    sortKey: 'createdAt',
    hideBelow: 'lg',
    cell: (candidate) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(candidate.createdAt)}</span>,
  },
]

/**
 * Everyone who applied to one of your jobs or was added to one. Other companies' applicants never
 * appear: candidates are shared across tenants, but this list is scoped through applications.
 */
export default function CandidatesPage() {
  const list = useListState({ defaultSort: { key: 'createdAt', direction: 'desc' } })
  const candidates = useCandidates({ page: list.page, sort: list.sort, query: list.query })
  const total = candidates.data?.totalElements

  return (
    <>
      <PageHeader
        title="Candidates"
        description={total === undefined ? 'People in your pipeline.' : `${formatNumber(total)} ${list.isFiltered ? 'matching' : 'people have applied to your jobs'}.`}
      />

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <SearchInput value={list.query} onChange={list.setQuery} placeholder="Search name or email" />
        </div>
        <div className={candidates.isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <DataTable
            label="Candidates"
            columns={COLUMNS}
            rows={candidates.data?.content}
            rowKey={(candidate) => candidate.id}
            loading={candidates.isPending}
            error={candidates.error}
            onRetry={() => candidates.refetch()}
            sort={list.sort}
            onSortChange={list.setSort}
            page={candidates.data}
            onPageChange={list.setPage}
            empty={
              list.isFiltered ? (
                <EmptyState
                  icon={SearchX}
                  title="No candidates match"
                  description="Try another name or email."
                  action={
                    <Button variant="outline" size="sm" onClick={list.clearFilters}>
                      Clear search
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={UsersRound}
                  title="No candidates yet"
                  description="People appear here once they apply to one of your jobs, or when you add them from a resume."
                  action={
                    <Button asChild size="sm">
                      <Link to="/app/jobs">Go to jobs</Link>
                    </Button>
                  }
                />
              )
            }
          />
        </div>
      </section>
    </>
  )
}
