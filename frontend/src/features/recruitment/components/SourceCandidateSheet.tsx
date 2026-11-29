import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FileDropzone } from '@/components/FileDropzone'
import { FormAlert } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { applyFieldErrors, errorMessage } from '@/lib/problem'

import { useSourceCandidate } from '../api/applications'
import { sourcedCandidateSchema, type SourcedCandidateInput, type SourcedCandidateValues } from '../schemas'
import type { Job } from '../types'

const EMPTY: SourcedCandidateInput = { name: '', email: '', phone: '', file: null }

/**
 * A recruiter adds someone to a job from a resume they received (referral, email, job fair). If the
 * email is already known, the API reuses that candidate's profile.
 */
export function SourceCandidateSheet({ job, open, onOpenChange }: { job: Job; open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const source = useSourceCandidate(job.id)
  const form = useForm<SourcedCandidateInput, unknown, SourcedCandidateValues>({ resolver: zodResolver(sourcedCandidateSchema), defaultValues: EMPTY })
  const { errors } = form.formState

  const { reset: resetForm } = form
  const { reset: resetSource } = source
  useEffect(() => {
    if (open) {
      resetForm(EMPTY)
      resetSource()
    }
  }, [open, resetForm, resetSource])

  const onSubmit = form.handleSubmit((values) =>
    source.mutate(values, {
      onSuccess: (application) => {
        toast.success(`${application.candidateName} added to ${job.title}`)
        onOpenChange(false)
        navigate(`/app/applications/${application.id}`)
      },
      onError: (error) => applyFieldErrors(error, form.setError, ['name', 'email', 'phone', 'file']),
    }),
  )

  return (
    <Sheet open={open} onOpenChange={(next) => !source.isPending && onOpenChange(next)}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border px-6 py-5">
          <SheetTitle className="text-lg">Add a candidate</SheetTitle>
          <SheetDescription>Add someone to {job.title} from their resume. They start in Applied.</SheetDescription>
        </SheetHeader>

        <form id="source-form" onSubmit={onSubmit} noValidate className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {source.isError && <FormAlert>{errorMessage(source.error)}</FormAlert>}
          <FormField label="Full name" error={errors.name?.message}>
            <Input autoFocus autoComplete="off" {...form.register('name')} />
          </FormField>
          <FormField label="Email" error={errors.email?.message} hint="If they already have a HireFlow profile, this links to it.">
            <Input type="email" autoComplete="off" placeholder="name@example.com" {...form.register('email')} />
          </FormField>
          <FormField label="Phone" optional error={errors.phone?.message}>
            <Input type="tel" autoComplete="off" placeholder="+91 98765 43210" {...form.register('phone')} />
          </FormField>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-foreground">Resume</p>
            <Controller
              control={form.control}
              name="file"
              render={({ field }) => (
                <FileDropzone
                  file={field.value}
                  onChange={field.onChange}
                  accept="application/pdf"
                  hint="PDF, up to 5 MB"
                  label="Attach their resume"
                  error={errors.file?.message}
                  disabled={source.isPending}
                />
              )}
            />
          </div>
        </form>

        <SheetFooter className="flex-row justify-end gap-2 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={source.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="source-form" disabled={source.isPending}>
            {source.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Add candidate
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
