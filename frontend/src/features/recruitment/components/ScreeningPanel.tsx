import { Check, CircleAlert, Loader2, Sparkles, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { ErrorState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatRelative } from '@/lib/format'
import { errorMessage } from '@/lib/problem'

import { useScreenings, useStartScreening } from '../api/screenings'
import type { Screening, ScoreBreakdown } from '../types'

const score = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

/**
 * AI screening for one application (docs/architecture.md §8). The AI only reads the resume; the
 * score is HireFlow's rubric, so every number here can be traced to the job and the resume's facts.
 * Violet marks AI features (DESIGN.md). Screening never moves the application.
 */
export function ScreeningPanel({ applicationId }: { applicationId: string }) {
  const screenings = useScreenings(applicationId)
  const start = useStartScreening(applicationId)

  const latest = screenings.data?.[0]
  const result = screenings.data?.find((s) => s.status === 'COMPLETED')
  const running = latest?.status === 'PENDING'

  return (
    <section aria-labelledby="screening-heading" className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
        <div className="flex min-w-0 gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ai-soft text-ai">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="screening-heading" className="text-[15px] font-semibold">
              AI screening
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              AI reads the resume; HireFlow scores it against this job. It never moves the application.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" disabled={running || start.isPending || screenings.isPending} onClick={() => start.mutate()}>
          {running || start.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles className="text-ai" aria-hidden="true" />}
          {result || latest ? 'Screen again' : 'Screen resume'}
        </Button>
      </div>

      <div className="space-y-5 p-6">
        {start.isError && <Notice>{errorMessage(start.error)}</Notice>}

        {screenings.isPending ? (
          <LoadingSkeleton lines={3} />
        ) : screenings.isError ? (
          <ErrorState message={errorMessage(screenings.error)} onRetry={() => screenings.refetch()} className="py-6" />
        ) : !latest ? (
          <p className="text-sm text-muted-foreground">
            Not screened yet. Screening compares the resume’s skills and dated work experience with this job’s requirements and
            explains the score.
          </p>
        ) : (
          <>
            {running && <Running />}
            {latest.status === 'FAILED' && (
              <Notice>
                {latest.errorMessage ?? 'The screening failed.'} {result ? 'The last completed screening is below.' : ''}
              </Notice>
            )}
            {result && <Result screening={result} />}
          </>
        )}
      </div>
    </section>
  )
}

function Running() {
  return (
    <div role="status" className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-medium text-ai">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Reading the resume and scoring it…
      </p>
      <Skeleton className="h-12 w-32" />
      <Skeleton className="h-2 w-full" />
      <Skeleton className="h-2 w-4/5" />
    </div>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-foreground">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

function Result({ screening }: { screening: Screening }) {
  const breakdown = screening.scoreBreakdown
  const matched = screening.matchedSkills ?? []
  const missing = screening.missingSkills ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-8">
        <div className="shrink-0">
          <p className="text-[13px] text-muted-foreground">Match score</p>
          <p className="mt-1 text-5xl leading-none font-semibold tracking-[-0.02em] text-foreground">
            {score.format(screening.matchScore ?? 0)}
            <span className="ml-1 text-base font-normal tracking-normal text-muted-foreground">/ 100</span>
          </p>
        </div>
        {screening.explanation && <p className="max-w-prose text-sm leading-relaxed text-foreground sm:pt-6">{screening.explanation}</p>}
      </div>

      {breakdown && <Meters breakdown={breakdown} />}

      {(matched.length > 0 || missing.length > 0) && (
        <div className="grid gap-5 sm:grid-cols-2">
          <SkillGroup title="Found in the resume" empty="None of the job’s skills.">
            {matched.map((m) => (
              <li key={m.skill} className="inline-flex h-7 items-center gap-1 rounded-md bg-ai-soft px-2.5 text-[13px] font-medium text-foreground">
                <Check className="size-3.5 text-ai" aria-hidden="true" />
                {m.skill}
                {!m.required && <span className="font-normal text-muted-foreground">· nice to have</span>}
              </li>
            ))}
          </SkillGroup>
          <SkillGroup title="Not found" empty="Nothing missing.">
            {missing.map((m) => (
              <li key={m.skill} className="inline-flex h-7 items-center gap-1 rounded-md bg-muted px-2.5 text-[13px] font-medium text-foreground">
                <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {m.skill}
                {m.required ? <span className="font-normal text-muted-foreground">· required</span> : null}
              </li>
            ))}
          </SkillGroup>
        </div>
      )}

      {matched.length > 0 && (
        <details className="group rounded-lg border border-border">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium text-foreground select-none">
            Evidence from the resume
          </summary>
          <ul className="space-y-2.5 border-t border-border px-3 py-3">
            {matched.map((m) => (
              <li key={m.skill} className="text-sm">
                <span className="font-medium text-foreground">{m.skill}</span>
                <q className="ml-2 text-muted-foreground">{m.evidence}</q>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-xs text-subtle">
        {[screening.modelName, screening.promptVersion, breakdown && `rubric ${breakdown.rubricVersion}`].filter(Boolean).join(' · ')}
        {screening.completedAt && (
          <>
            {' · '}
            <time dateTime={screening.completedAt} title={new Date(screening.completedAt).toLocaleString()}>
              {formatRelative(screening.completedAt)}
            </time>
          </>
        )}
      </p>
    </div>
  )
}

/** One meter per rubric part: name, what was compared, the bar, and the points as text (never the bar alone). */
function Meters({ breakdown }: { breakdown: ScoreBreakdown }) {
  const { requiredSkills: required, preferredSkills: preferred, experience } = breakdown
  const rows = [
    { name: 'Required skills', detail: required.total ? `${required.matched} of ${required.total}` : 'None listed', points: required.points, weight: required.weight },
    { name: 'Nice-to-have skills', detail: preferred.total ? `${preferred.matched} of ${preferred.total}` : 'None listed', points: preferred.points, weight: preferred.weight },
    {
      name: 'Experience',
      detail: `${score.format(experience.years)} yrs${experience.minimum ? ` · min ${experience.minimum}` : ' · no minimum'}`,
      points: experience.points,
      weight: experience.weight,
    },
  ]
  return (
    <ul aria-label="How the score was made" className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[180px_1fr_72px]">
          <p className="text-sm text-foreground">
            {row.name} <span className="text-muted-foreground">· {row.detail}</span>
          </p>
          <p className="text-right text-sm font-medium text-foreground tabular-nums sm:order-last">
            {score.format(row.points)} <span className="font-normal text-muted-foreground">/ {row.weight}</span>
          </p>
          <div aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-ai/15 sm:col-span-1">
            <div className="h-full rounded-full bg-ai" style={{ width: `${row.weight ? (row.points / row.weight) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function SkillGroup({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <div>
      <h3 className="text-[13px] text-muted-foreground">{title}</h3>
      {children.length ? (
        <ul aria-label={title} className="mt-2 flex flex-wrap gap-1.5">
          {children}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-subtle">{empty}</p>
      )}
    </div>
  )
}
