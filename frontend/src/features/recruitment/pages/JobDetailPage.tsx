import { BriefcaseBusiness, Inbox, KanbanSquare, Pencil, Send, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DescriptionList } from '@/components/DescriptionList'
import { EmptyState, ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { formatDate, formatNumber } from '@/lib/format'
import { errorMessage, statusOf } from '@/lib/problem'
import { useListState } from '@/lib/use-list-state'

import { useApplications } from '../api/applications'
import { useChangeJobStatus, useDeleteJob, useJob } from '../api/jobs'
import { ApplicationsTable } from '../components/ApplicationsTable'
import { NotFoundCard } from '../components/NotFoundCard'
import { SkillList } from '../components/SkillList'
import { SourceCandidateSheet } from '../components/SourceCandidateSheet'
import { employmentTypeLabel, experienceRange, salaryRange } from '../pipeline'
import type { Job, JobStatus } from '../types'

/** /app/jobs/:id: the posting, its lifecycle actions, and who applied. */
export default function JobDetailPage() {
  const { id = '' } = useParams()
  const job = useJob(id)

  if (job.isPending) {
    return (
      <>
        <PageHeader title="Job" back={{ to: '/app/jobs', label: 'Jobs' }} />
        <div className="rounded-xl border border-border bg-card p-6">
          <LoadingSkeleton lines={8} />
        </div>
      </>
    )
  }
  if (job.isError) {
    return statusOf(job.error) === 404 ? (
      <NotFoundCard icon={BriefcaseBusiness} title="Job not found" back={{ to: '/app/jobs', label: 'Back to jobs' }} />
    ) : (
      <ErrorState message={errorMessage(job.error)} onRetry={() => job.refetch()} />
    )
  }
  return <JobDetail job={job.data} />
}

const STATUS_TOAST: Record<JobStatus, string> = {
  PUBLISHED: 'Published: it’s on the job board now',
  CLOSED: 'Closed: it no longer takes applications',
  DRAFT: 'Saved as draft',
}

function JobDetail({ job }: { job: Job }) {
  const navigate = useNavigate()
  const changeStatus = useChangeJobStatus(job.id)
  const remove = useDeleteJob(job.id)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sourcing, setSourcing] = useState(false)

  const setStatus = (status: JobStatus) =>
    changeStatus.mutate(status, {
      onSuccess: (saved) => toast.success(STATUS_TOAST[saved.status]),
      onError: (error) => toast.error(errorMessage(error)),
    })

  const deleteDraft = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.success(`${job.title} deleted`)
        navigate('/app/jobs', { replace: true })
      },
    })

  const closed = job.status === 'CLOSED'

  return (
    <>
      <PageHeader
        title={job.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status} />
            <span>{[employmentTypeLabel(job.employmentType), job.location].filter(Boolean).join(' · ')}</span>
          </span>
        }
        back={{ to: '/app/jobs', label: 'Jobs' }}
        actions={
          <>
            {job.status === 'DRAFT' && (
              <Button variant="outline" onClick={() => setConfirmDelete(true)} className="text-danger hover:bg-danger-soft hover:text-danger">
                <Trash2 aria-hidden="true" />
                Delete draft
              </Button>
            )}
            {job.status === 'PUBLISHED' && (
              <Button variant="outline" onClick={() => setStatus('CLOSED')} disabled={changeStatus.isPending}>
                Close job
              </Button>
            )}
            {!closed && (
              <Button variant={job.status === 'DRAFT' ? 'outline' : 'default'} asChild>
                <Link to={`/app/jobs/${job.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Link>
              </Button>
            )}
            {job.status === 'DRAFT' && (
              <Button onClick={() => setStatus('PUBLISHED')} disabled={changeStatus.isPending}>
                <Send aria-hidden="true" />
                Publish
              </Button>
            )}
            {closed && (
              <Button onClick={() => setStatus('PUBLISHED')} disabled={changeStatus.isPending}>
                Reopen job
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="about-heading" className="rounded-xl border border-border bg-card p-6 lg:col-span-2">
          <h2 id="about-heading" className="text-[15px] font-semibold">
            About the role
          </h2>
          <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line text-foreground">{job.description}</p>
          <div className="mt-6 space-y-4 border-t border-border pt-5">
            <SkillList label="Required skills" skills={job.requiredSkills} tone="required" />
            {job.preferredSkills.length > 0 && <SkillList label="Nice to have" skills={job.preferredSkills} tone="preferred" />}
          </div>
        </section>

        <section aria-label="Job facts" className="rounded-xl border border-border bg-card p-6">
          <DescriptionList
            columns={1}
            items={[
              { label: 'Experience', value: experienceRange(job.minExperience, job.maxExperience) },
              { label: 'Salary', value: salaryRange(job.salaryMin, job.salaryMax) },
              { label: 'Applications', value: formatNumber(job.applicationCount) },
              { label: 'Published', value: job.publishedAt ? formatDate(job.publishedAt) : 'Not yet' },
              { label: 'Created', value: formatDate(job.createdAt) },
            ]}
          />
        </section>
      </div>

      <Applicants job={job} onAdd={closed ? undefined : () => setSourcing(true)} />

      <SourceCandidateSheet job={job} open={sourcing} onOpenChange={setSourcing} />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          setConfirmDelete(open)
          if (!open) remove.reset()
        }}
        title={`Delete ${job.title}?`}
        description="The draft is removed for good. Only drafts can be deleted; nobody has applied to it."
        confirmLabel="Delete draft"
        tone="danger"
        pending={remove.isPending}
        error={remove.isError && errorMessage(remove.error)}
        onConfirm={deleteDraft}
      />
    </>
  )
}

function Applicants({ job, onAdd }: { job: Job; onAdd?: () => void }) {
  const list = useListState({ defaultSort: { key: 'appliedAt', direction: 'desc' } })
  const applications = useApplications({ page: list.page, sort: list.sort, jobId: job.id })

  const addButton = onAdd && (
    <Button variant="outline" size="sm" onClick={onAdd}>
      <UserPlus aria-hidden="true" />
      Add candidate
    </Button>
  )

  return (
    <section aria-labelledby="applicants-heading" className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h2 id="applicants-heading" className="text-[15px] font-semibold">
            Applicants
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Everyone who applied or was added, newest first.</p>
        </div>
        <div className="flex gap-2">
          {job.applicationCount > 0 && (
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/app/applications?jobId=${job.id}`}>
                <KanbanSquare aria-hidden="true" />
                Open in pipeline
              </Link>
            </Button>
          )}
          {addButton}
        </div>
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
        showJob={false}
        empty={
          <EmptyState
            icon={Inbox}
            title="No applicants yet"
            description={
              job.status === 'PUBLISHED'
                ? 'Candidates apply from the job board. You can also add someone from a resume you received.'
                : job.status === 'DRAFT'
                  ? 'Publish the job so candidates can apply, or add someone from a resume you received.'
                  : 'This job is closed. Reopen it to take applications again.'
            }
            action={addButton}
          />
        }
      />
    </section>
  )
}
