import { zodResolver } from '@hookform/resolvers/zod'
import { BriefcaseBusiness, Loader2, Lock } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { EmptyState, ErrorState } from '@/components/EmptyState'
import { FormAlert } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { TagInput } from '@/components/TagInput'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { applyFieldErrors, errorMessage, statusOf } from '@/lib/problem'

import { useJob, useSaveJob } from '../api/jobs'
import { NotFoundCard } from '../components/NotFoundCard'
import { EMPLOYMENT_TYPES } from '../pipeline'
import { jobSchema, jobValuesOf, type JobValues } from '../schemas'
import type { Job } from '../types'

const FIELDS = [
  'title',
  'description',
  'requiredSkills',
  'preferredSkills',
  'minExperience',
  'maxExperience',
  'employmentType',
  'location',
  'salaryMin',
  'salaryMax',
] as const

/** /app/jobs/new and /app/jobs/:id/edit. */
export default function JobFormPage() {
  const { id } = useParams()
  return id ? <EditJob id={id} /> : <JobForm />
}

function EditJob({ id }: { id: string }) {
  const job = useJob(id)
  if (job.isPending) {
    return (
      <>
        <PageHeader title="Edit job" back={{ to: `/app/jobs/${id}`, label: 'Back to job' }} />
        <div className="max-w-3xl rounded-xl border border-border bg-card p-6">
          <LoadingSkeleton lines={8} />
        </div>
      </>
    )
  }
  if (job.isError) {
    return statusOf(job.error) === 404 ? <NotFoundCard icon={BriefcaseBusiness} title="Job not found" back={{ to: '/app/jobs', label: 'Back to jobs' }} /> : <ErrorState message={errorMessage(job.error)} onRetry={() => job.refetch()} />
  }
  if (job.data.status === 'CLOSED') {
    // The API refuses edits to closed jobs; say so before anyone fills in the form.
    return (
      <>
        <PageHeader title={`Edit ${job.data.title}`} back={{ to: `/app/jobs/${id}`, label: 'Back to job' }} />
        <div className="max-w-3xl rounded-xl border border-border bg-card">
          <EmptyState
            icon={Lock}
            title="Closed jobs can't be edited"
            description="Reopen the job first. Reopening puts it back on the job board."
            action={
              <Button asChild variant="outline" size="sm">
                <Link to={`/app/jobs/${id}`}>Back to job</Link>
              </Button>
            }
          />
        </div>
      </>
    )
  }
  return <JobForm job={job.data} />
}

function JobForm({ job }: { job?: Job }) {
  const navigate = useNavigate()
  const save = useSaveJob(job?.id)
  const form = useForm<JobValues>({ resolver: zodResolver(jobSchema), defaultValues: jobValuesOf(job) })
  const { errors } = form.formState

  const onSubmit = form.handleSubmit((values) =>
    save.mutate(values, {
      onSuccess: (saved) => {
        toast.success(job ? 'Job saved' : 'Draft created', {
          description: job ? undefined : 'Publish it when it’s ready to appear on the job board.',
        })
        navigate(`/app/jobs/${saved.id}`)
      },
      onError: (error) => applyFieldErrors(error, form.setError, FIELDS),
    }),
  )

  const backTo = job ? `/app/jobs/${job.id}` : '/app/jobs'

  return (
    <>
      <PageHeader
        title={job ? `Edit ${job.title}` : 'New job'}
        description={job ? undefined : 'Saved as a draft. Nobody outside your company sees it until you publish it.'}
        back={{ to: backTo, label: job ? 'Back to job' : 'Jobs' }}
      />

      <form onSubmit={onSubmit} noValidate className="max-w-3xl space-y-6">
        {save.isError && <FormAlert>{errorMessage(save.error)}</FormAlert>}

        <fieldset className="rounded-xl border border-border bg-card p-6">
          <legend className="sr-only">The role</legend>
          <h2 className="text-[15px] font-semibold">The role</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">What candidates see first on the job board.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <FormField label="Job title" error={errors.title?.message} className="sm:col-span-2">
              <Input autoFocus autoComplete="off" placeholder="Senior Java Developer" {...form.register('title')} />
            </FormField>
            <FormField label="Employment type" error={errors.employmentType?.message}>
              <NativeSelect {...form.register('employmentType')}>
                <option value="" disabled>
                  Choose a type
                </option>
                {EMPLOYMENT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Location" optional error={errors.location?.message}>
              <Input autoComplete="off" placeholder="Bengaluru (hybrid)" {...form.register('location')} />
            </FormField>
            <FormField label="Description" error={errors.description?.message} hint="Responsibilities, team and what a good first year looks like." className="sm:col-span-2">
              <Textarea rows={10} {...form.register('description')} />
            </FormField>
          </div>
        </fieldset>

        <fieldset className="rounded-xl border border-border bg-card p-6">
          <legend className="sr-only">Skills and experience</legend>
          <h2 className="text-[15px] font-semibold">Skills and experience</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Candidate matching compares these with the skills found in each resume, so name skills the way a resume would.
          </p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="requiredSkills"
              render={({ field }) => (
                <FormField label="Required skills" error={errors.requiredSkills?.message ?? errors.requiredSkills?.[0]?.message} hint="Press Enter or comma after each one." className="sm:col-span-2">
                  <TagInput value={field.value} onChange={field.onChange} placeholder="Java, Spring Boot, PostgreSQL" />
                </FormField>
              )}
            />
            <Controller
              control={form.control}
              name="preferredSkills"
              render={({ field }) => (
                <FormField label="Nice-to-have skills" optional error={errors.preferredSkills?.message ?? errors.preferredSkills?.[0]?.message} className="sm:col-span-2">
                  <TagInput value={field.value} onChange={field.onChange} placeholder="Kafka, Kubernetes" />
                </FormField>
              )}
            />
            <FormField label="Minimum experience (years)" optional error={errors.minExperience?.message}>
              <Input inputMode="numeric" autoComplete="off" placeholder="2" {...form.register('minExperience')} />
            </FormField>
            <FormField label="Maximum experience (years)" optional error={errors.maxExperience?.message}>
              <Input inputMode="numeric" autoComplete="off" placeholder="6" {...form.register('maxExperience')} />
            </FormField>
          </div>
        </fieldset>

        <fieldset className="rounded-xl border border-border bg-card p-6">
          <legend className="sr-only">Pay</legend>
          <h2 className="text-[15px] font-semibold">Pay</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Shown on the job board as entered. Leave both empty to keep pay private.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <FormField label="Salary from" optional error={errors.salaryMin?.message}>
              <Input inputMode="decimal" autoComplete="off" placeholder="1200000" className="tabular-nums" {...form.register('salaryMin')} />
            </FormField>
            <FormField label="Salary up to" optional error={errors.salaryMax?.message}>
              <Input inputMode="decimal" autoComplete="off" placeholder="1800000" className="tabular-nums" {...form.register('salaryMax')} />
            </FormField>
          </div>
        </fieldset>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" asChild>
            <Link to={backTo}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {job ? 'Save changes' : 'Create draft'}
          </Button>
        </div>
      </form>
    </>
  )
}
