import { Inbox, UserX } from 'lucide-react'
import { useParams } from 'react-router'

import { DescriptionList } from '@/components/DescriptionList'
import { EmptyState, ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { formatDate, initials } from '@/lib/format'
import { errorMessage, statusOf } from '@/lib/problem'
import { useListState } from '@/lib/use-list-state'

import { useApplications } from '../api/applications'
import { useCandidate } from '../api/candidates'
import { ApplicationsTable } from '../components/ApplicationsTable'
import { NotFoundCard } from '../components/NotFoundCard'
import type { Candidate } from '../types'

const BACK = { to: '/app/candidates', label: 'Candidates' }

/** /app/candidates/:id: a candidate's profile and every application they made to your company. */
export default function CandidateProfilePage() {
  const { id = '' } = useParams()
  const candidate = useCandidate(id)

  if (candidate.isPending) {
    return (
      <>
        <PageHeader title="Candidate" back={BACK} />
        <div className="rounded-xl border border-border bg-card p-6">
          <LoadingSkeleton lines={5} />
        </div>
      </>
    )
  }
  if (candidate.isError) {
    return statusOf(candidate.error) === 404 ? (
      <NotFoundCard icon={UserX} title="Candidate not found" back={{ to: BACK.to, label: 'Back to candidates' }} />
    ) : (
      <ErrorState message={errorMessage(candidate.error)} onRetry={() => candidate.refetch()} />
    )
  }
  return <Profile candidate={candidate.data} />
}

function Profile({ candidate }: { candidate: Candidate }) {
  const list = useListState({ defaultSort: { key: 'appliedAt', direction: 'desc' } })
  const applications = useApplications({ page: list.page, sort: list.sort, candidateId: candidate.id })

  return (
    <>
      <PageHeader title={candidate.name} description={candidate.location ?? undefined} back={BACK} />

      <section aria-label="Candidate details" className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-4 border-b border-border p-6">
          <Avatar className="size-14">
            <AvatarFallback className="bg-accent text-base font-semibold text-primary">{initials(candidate.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <a href={`mailto:${candidate.email}`} className="block truncate text-sm text-muted-foreground hover:text-primary hover:underline">
              {candidate.email}
            </a>
            <p className="mt-1 text-xs text-subtle">
              {candidate.hasAccount ? 'Has a HireFlow account' : 'Added from a resume; hasn’t signed up'}
            </p>
          </div>
        </div>
        <div className="p-6">
          <DescriptionList
            columns={3}
            items={[
              { label: 'Phone', value: candidate.phone },
              { label: 'Location', value: candidate.location },
              { label: 'First seen', value: formatDate(candidate.createdAt) },
            ]}
          />
          {candidate.profileSummary && (
            <div className="mt-6 border-t border-border pt-5">
              <h2 className="text-[13px] text-muted-foreground">Summary</h2>
              <p className="mt-1 max-w-prose text-sm leading-relaxed break-words whitespace-pre-line text-foreground">{candidate.profileSummary}</p>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="their-applications" className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-6 py-4">
          <h2 id="their-applications" className="text-[15px] font-semibold">
            Applications
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Their applications to your company’s jobs.</p>
        </div>
        <ApplicationsTable
          data={applications.data}
          loading={applications.isPending}
          refreshing={applications.isPlaceholderData}
          error={applications.error}
          onRetry={() => applications.refetch()}
          sort={list.sort}
          onSortChange={list.setSort}
          onPageChange={list.setPage}
          showCandidate={false}
          empty={<EmptyState icon={Inbox} title="No applications" description="They have no applications to your jobs right now." />}
        />
      </section>
    </>
  )
}
