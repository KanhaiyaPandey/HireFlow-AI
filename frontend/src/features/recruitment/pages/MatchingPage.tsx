import { Briefcase, CircleCheck, Inbox, Loader2, SearchX, Sparkles, Users } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { DataTable, type Column } from '@/components/DataTable'
import { EmptyState, ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { StatCard } from '@/components/StatCard'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { formatDate, formatNumber } from '@/lib/format'
import { errorMessage } from '@/lib/problem'
import { useListState } from '@/lib/use-list-state'

import { useJobOptions } from '../api/jobs'
import { useJobMatches, useScreenJob, useScreeningSummary, useStartScreening } from '../api/screenings'
import type { BulkScreeningResult, Job, JobMatch } from '../types'

const FILTERS = ['jobId'] as const
const score = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

/**
 * /app/ai/screening: the candidate matching dashboard. One job's applicants, best match first.
 * Every score comes from HireFlow's rubric (Java), never from the AI, and nothing here changes an
 * application: recruiters use it to decide whom to read first.
 */
export default function MatchingPage() {
  const list = useListState({ defaultSort: { key: 'matchScore', direction: 'desc' }, filters: FILTERS })
  const jobs = useJobOptions()

  // Until the user picks one, show the newest job that has applicants.
  const fallback = jobs.data?.find((job) => job.applicationCount > 0) ?? jobs.data?.[0]
  const job = jobs.data?.find((j) => j.id === list.filters.jobId) ?? fallback

  return (
    <>
      <PageHeader
        title="Candidate matching"
        description="A job’s applicants, ranked by how well their resume matches it. AI reads the resumes; HireFlow’s rubric computes every score."
      />

      {jobs.isPending ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <LoadingSkeleton lines={4} />
        </div>
      ) : jobs.isError ? (
        <ErrorState message={errorMessage(jobs.error)} onRetry={() => jobs.refetch()} />
      ) : !job ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={Briefcase}
            title="No jobs yet"
            description="Create and publish a job. Once candidates apply, you can screen them here and see who matches best."
            action={
              <Button asChild size="sm">
                <Link to="/app/jobs/new">New job</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <JobMatching job={job} jobs={jobs.data} list={list} />
      )}
    </>
  )
}

type ListState = ReturnType<typeof useListState<(typeof FILTERS)[number]>>

function JobMatching({ job, jobs, list }: { job: Job; jobs: Job[]; list: ListState }) {
  const summary = useScreeningSummary(job.id)
  const running = (summary.data?.running ?? 0) > 0
  const matches = useJobMatches({ jobId: job.id, page: list.page, sort: list.sort, query: list.query, live: running })
  const screenJob = useScreenJob(job.id)
  const waiting = summary.data?.notScreened ?? 0

  const screenAll = () =>
    screenJob.mutate(undefined, {
      onSuccess: (result) => toastFor(result),
      onError: (error) => toast.error(errorMessage(error)),
    })

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full space-y-1.5 sm:max-w-sm">
          <Label htmlFor="matching-job" className="text-[13px] font-medium">
            Job
          </Label>
          <NativeSelect id="matching-job" value={job.id} onChange={(event) => list.setFilter('jobId', event.target.value)}>
            {jobs.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title} · {formatNumber(option.applicationCount)} {option.applicationCount === 1 ? 'applicant' : 'applicants'}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button onClick={screenAll} disabled={waiting === 0 || screenJob.isPending || summary.isPending}>
          {screenJob.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {waiting > 0 ? `Screen ${formatNumber(waiting)} not screened` : 'Everyone is screened'}
        </Button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Applicants" icon={Users} value={summary.data?.applicants} loading={summary.isPending} error={summary.isError} />
        <StatCard
          label="Screened"
          icon={CircleCheck}
          accent="ai"
          value={summary.data?.screened}
          loading={summary.isPending}
          error={summary.isError}
          hint={running ? `${formatNumber(summary.data?.running ?? 0)} running now` : 'With a match score'}
        />
        <StatCard
          label="Not screened"
          icon={Inbox}
          value={summary.data?.notScreened}
          loading={summary.isPending}
          error={summary.isError}
          hint="No score yet, or the last run failed"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={list.query} onChange={list.setQuery} placeholder="Search name or email" />
          <p className="text-xs text-muted-foreground">Scores help you decide whom to read first. They never move an application.</p>
        </div>
        <div className={matches.isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <DataTable
            label={`Applicants to ${job.title}, by match score`}
            columns={COLUMNS}
            rows={matches.data?.content}
            rowKey={(m) => m.applicationId}
            loading={matches.isPending}
            error={matches.error}
            onRetry={() => matches.refetch()}
            sort={list.sort}
            onSortChange={list.setSort}
            page={matches.data}
            onPageChange={list.setPage}
            empty={
              list.query ? (
                <EmptyState icon={SearchX} title="No applicants match" description="Try another name or email." />
              ) : (
                <EmptyState
                  icon={Inbox}
                  title="No applicants yet"
                  description="Applicants to this job appear here. Add one from a resume on the job's page, or wait for applications."
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/app/jobs/${job.id}`}>Open the job</Link>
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

function toastFor(result: BulkScreeningResult) {
  const skipped = [
    result.noText > 0 && `${result.noText} without readable resume text`,
    result.overQuota > 0 && `${result.overQuota} over today's quota`,
  ].filter(Boolean)
  const description = [skipped.length > 0 && `Skipped ${skipped.join(' and ')}.`, result.moreWaiting && 'More are waiting: run it again when these finish.']
    .filter(Boolean)
    .join(' ')
  if (result.started === 0) {
    toast.error('No screenings started', { description: description || undefined })
  } else {
    toast.success(`Started ${result.started} ${result.started === 1 ? 'screening' : 'screenings'}`, {
      description: description || 'Scores appear here as each one finishes.',
    })
  }
}

const COLUMNS: Column<JobMatch>[] = [
  {
    id: 'candidate',
    header: 'Candidate',
    sortKey: 'candidateName',
    className: 'w-full max-w-0',
    cell: (m) => (
      <div className="min-w-0">
        <Link to={`/app/applications/${m.applicationId}`} className="block truncate font-medium text-foreground hover:text-primary hover:underline">
          {m.candidateName}
        </Link>
        <p className="truncate text-xs text-muted-foreground">{m.candidateEmail}</p>
      </div>
    ),
  },
  { id: 'score', header: 'Match score', sortKey: 'matchScore', cell: (m) => <ScoreCell match={m} /> },
  {
    id: 'required',
    header: 'Required skills',
    hideBelow: 'md',
    cell: (m) =>
      m.score ? (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
          {m.score.requiredTotal ? `${m.score.requiredMatched} of ${m.score.requiredTotal}` : 'None listed'}
        </span>
      ) : (
        <span className="text-subtle">—</span>
      ),
  },
  {
    id: 'experience',
    header: 'Experience',
    hideBelow: 'lg',
    cell: (m) =>
      m.score ? (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums">{score.format(m.score.experienceYears)} yrs</span>
      ) : (
        <span className="text-subtle">—</span>
      ),
  },
  { id: 'stage', header: 'Stage', hideBelow: 'sm', cell: (m) => <StatusBadge status={m.applicationStatus} /> },
  {
    id: 'applied',
    header: 'Applied',
    sortKey: 'appliedAt',
    hideBelow: 'lg',
    cell: (m) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(m.appliedAt)}</span>,
  },
]

/** The score with a small meter, or what is happening instead: running, failed, or not screened (with a button). */
function ScoreCell({ match }: { match: JobMatch }) {
  const runningNow = match.latest?.status === 'PENDING'
  if (match.score && !runningNow) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-10 text-right text-sm font-semibold text-foreground tabular-nums">{score.format(match.score.matchScore)}</span>
        <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-ai/15">
          <span className="block h-full rounded-full bg-ai" style={{ width: `${match.score.matchScore}%` }} />
        </span>
        {match.latest?.status === 'FAILED' && <span className="text-xs text-muted-foreground">last run failed</span>}
      </div>
    )
  }
  if (runningNow) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-ai">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Screening…
      </span>
    )
  }
  return <ScreenOne match={match} />
}

function ScreenOne({ match }: { match: JobMatch }) {
  const start = useStartScreening(match.applicationId)
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <span className="text-xs text-muted-foreground">{match.latest?.status === 'FAILED' ? 'Failed' : 'Not screened'}</span>
      <Button
        variant="outline"
        size="sm"
        className="h-7 px-2 text-xs"
        disabled={start.isPending}
        aria-label={`Screen ${match.candidateName}`}
        onClick={() => start.mutate(undefined, { onError: (error) => toast.error(errorMessage(error)) })}
      >
        {start.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles className="text-ai" aria-hidden="true" />}
        Screen
      </Button>
    </div>
  )
}
