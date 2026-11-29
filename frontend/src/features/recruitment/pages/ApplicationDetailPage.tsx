import { Download, FileX, Loader2 } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { DescriptionList } from '@/components/DescriptionList'
import { ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import { errorMessage, statusOf } from '@/lib/problem'

import { useApplication, useDownloadResume } from '../api/applications'
import { NotesPanel } from '../components/NotesPanel'
import { ScreeningPanel } from '../components/ScreeningPanel'
import { NotFoundCard } from '../components/NotFoundCard'
import { StatusActions } from '../components/StatusMoves'
import { StatusTimeline } from '../components/StatusTimeline'
import type { Application } from '../types'

const BACK = { to: '/app/applications', label: 'Applications' }

/** /app/applications/:id: one candidate's application to one job, its pipeline moves, history and notes. */
export default function ApplicationDetailPage() {
  const { id = '' } = useParams()
  const application = useApplication(id)

  if (application.isPending) {
    return (
      <>
        <PageHeader title="Application" back={BACK} />
        <div className="rounded-xl border border-border bg-card p-6">
          <LoadingSkeleton lines={6} />
        </div>
      </>
    )
  }
  if (application.isError) {
    return statusOf(application.error) === 404 ? (
      <NotFoundCard icon={FileX} title="Application not found" back={{ to: BACK.to, label: 'Back to applications' }} />
    ) : (
      <ErrorState message={errorMessage(application.error)} onRetry={() => application.refetch()} />
    )
  }
  return <Detail application={application.data} />
}

function Detail({ application }: { application: Application }) {
  const download = useDownloadResume()

  return (
    <>
      <PageHeader
        title={application.candidateName}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge status={application.status} />
            <span>
              For{' '}
              <Link to={`/app/jobs/${application.jobId}`} className="font-medium text-foreground hover:text-primary hover:underline">
                {application.jobTitle}
              </Link>
            </span>
          </span>
        }
        back={BACK}
        actions={<StatusActions application={application} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section aria-labelledby="candidate-heading" className="rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <h2 id="candidate-heading" className="text-[15px] font-semibold">
                Candidate
              </h2>
              <Button
                variant="outline"
                size="sm"
                disabled={download.isPending}
                onClick={() => download.mutate(application.resumeId, { onError: (error) => toast.error(errorMessage(error)) })}
              >
                {download.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                Download resume
              </Button>
            </div>
            <div className="p-6">
              <DescriptionList
                items={[
                  {
                    label: 'Name',
                    value: (
                      <Link to={`/app/candidates/${application.candidateId}`} className="text-primary hover:underline">
                        {application.candidateName}
                      </Link>
                    ),
                  },
                  { label: 'Email', value: <a href={`mailto:${application.candidateEmail}`} className="hover:text-primary hover:underline">{application.candidateEmail}</a> },
                  { label: 'Source', value: application.source === 'RECRUITER' ? 'Added by a recruiter' : 'Applied from the job board' },
                  { label: 'Applied', value: formatDate(application.appliedAt) },
                ]}
              />
            </div>
          </section>

          <ScreeningPanel applicationId={application.id} />

          <section aria-labelledby="notes-heading" className="rounded-xl border border-border bg-card p-6">
            <h2 id="notes-heading" className="mb-4 text-[15px] font-semibold">
              Notes
            </h2>
            <NotesPanel applicationId={application.id} />
          </section>
        </div>

        <section aria-labelledby="history-heading" className="self-start rounded-xl border border-border bg-card p-6">
          <h2 id="history-heading" className="mb-4 text-[15px] font-semibold">
            History
          </h2>
          <StatusTimeline applicationId={application.id} />
        </section>
      </div>
    </>
  )
}
