import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, StickyNote } from 'lucide-react'
import { useForm } from 'react-hook-form'

import { EmptyState, ErrorState } from '@/components/EmptyState'
import { FormField } from '@/components/FormField'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatRelative, initials } from '@/lib/format'
import { applyFieldErrors, errorMessage } from '@/lib/problem'

import { useAddNote, useApplicationNotes } from '../api/applications'
import { noteSchema } from '../schemas'

/** Internal notes on an application, newest first. Candidates never see them. */
export function NotesPanel({ applicationId }: { applicationId: string }) {
  const notes = useApplicationNotes(applicationId)
  const add = useAddNote(applicationId)
  const form = useForm<{ body: string }>({ resolver: zodResolver(noteSchema), defaultValues: { body: '' } })

  const onSubmit = form.handleSubmit(({ body }) =>
    add.mutate(body, {
      onSuccess: () => form.reset({ body: '' }),
      onError: (error) => {
        if (!applyFieldErrors(error, form.setError, ['body'])) form.setError('body', { message: errorMessage(error) })
      },
    }),
  )

  return (
    <div className="space-y-5">
      <form onSubmit={onSubmit} noValidate className="space-y-2">
        <FormField label="Add a note" hint="Only your company's HR admins and recruiters can see notes." error={form.formState.errors.body?.message}>
          <Textarea rows={3} placeholder="What stood out, what to ask next…" {...form.register('body')} />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={add.isPending}>
            {add.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Add note
          </Button>
        </div>
      </form>

      {notes.isPending ? (
        <LoadingSkeleton lines={3} />
      ) : notes.isError ? (
        <ErrorState message={errorMessage(notes.error)} onRetry={() => notes.refetch()} className="py-6" />
      ) : notes.data.length === 0 ? (
        <EmptyState icon={StickyNote} title="No notes yet" description="Notes keep the hiring team on the same page between interviews." className="py-6" />
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {notes.data.map((note) => (
            <li key={note.id} className="flex gap-3 py-4">
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">{initials(note.authorName)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium text-foreground">{note.authorName}</span>{' '}
                  <time dateTime={note.createdAt} title={new Date(note.createdAt).toLocaleString()} className="text-xs text-muted-foreground">
                    {formatRelative(note.createdAt)}
                  </time>
                </p>
                <p className="mt-1 text-sm break-words whitespace-pre-line text-foreground">{note.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
