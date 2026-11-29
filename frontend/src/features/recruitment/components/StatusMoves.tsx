import { ArrowRight, ChevronDown, Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { humanise } from '@/lib/format'
import { errorMessage } from '@/lib/problem'

import { useChangeApplicationStatus } from '../api/applications'
import { FINAL_STATUSES, moveLabel } from '../pipeline'
import { reasonSchema } from '../schemas'
import type { Application, ApplicationStatus } from '../types'

/**
 * Moving an application. Only the moves in `allowedNextStatuses` are offered (the API decides them).
 * Ordinary moves happen at once; SELECTED and REJECTED end the pipeline, so they ask first and take an
 * optional reason that is kept in the history.
 */
function useStatusMove(application: Application) {
  const change = useChangeApplicationStatus()
  const [finalMove, setFinalMove] = useState<ApplicationStatus | null>(null)

  const move = (status: ApplicationStatus) => {
    if (FINAL_STATUSES.has(status)) {
      change.reset()
      setFinalMove(status)
      return
    }
    change.mutate(
      { id: application.id, status },
      {
        onSuccess: (saved) => toast.success(`${saved.candidateName} moved to ${humanise(saved.status).toLowerCase()}`),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  const dialog = (
    <FinalMoveDialog
      application={application}
      status={finalMove}
      pending={change.isPending}
      error={change.isError ? errorMessage(change.error) : undefined}
      onOpenChange={(open) => !open && setFinalMove(null)}
      onConfirm={(reason) =>
        finalMove &&
        change.mutate(
          { id: application.id, status: finalMove, reason },
          {
            onSuccess: (saved) => {
              setFinalMove(null)
              toast.success(saved.status === 'SELECTED' ? `${saved.candidateName} selected` : `${saved.candidateName} rejected`)
            },
          },
        )
      }
    />
  )

  return { move, dialog, pending: change.isPending }
}

/** The detail page: one button per allowed move, Reject last and in red. */
export function StatusActions({ application }: { application: Application }) {
  const { move, dialog, pending } = useStatusMove(application)
  const moves = application.allowedNextStatuses
  if (moves.length === 0) return null

  return (
    <>
      {moves
        .filter((status) => status !== 'REJECTED')
        .map((status) => (
          <Button key={status} variant={status === 'SELECTED' ? 'default' : 'outline'} disabled={pending} onClick={() => move(status)}>
            {moveLabel(status, application.status)}
          </Button>
        ))}
      {moves.includes('REJECTED') && (
        <Button variant="outline" disabled={pending} onClick={() => move('REJECTED')} className="text-danger hover:bg-danger-soft hover:text-danger">
          Reject
        </Button>
      )}
      {dialog}
    </>
  )
}

/** A board card: a compact "Move" menu with the same moves. */
export function MoveMenu({ application }: { application: Application }) {
  const { move, dialog, pending } = useStatusMove(application)
  const moves = application.allowedNextStatuses
  if (moves.length === 0) return null
  const forward = moves.filter((status) => status !== 'REJECTED')

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" disabled={pending} className="h-7 gap-1 px-2 text-xs" aria-label={`Move ${application.candidateName}`}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Move
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {forward.map((status) => (
            <DropdownMenuItem key={status} onSelect={() => move(status)}>
              <ArrowRight aria-hidden="true" />
              {moveLabel(status, application.status)}
            </DropdownMenuItem>
          ))}
          {moves.includes('REJECTED') && (
            <>
              {forward.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem variant="destructive" onSelect={() => move('REJECTED')}>
                Reject
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  )
}

interface FinalMoveDialogProps {
  application: Application
  status: ApplicationStatus | null
  pending: boolean
  error?: string
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
}

function FinalMoveDialog({ application, status, pending, error, onOpenChange, onConfirm }: FinalMoveDialogProps) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string>()
  const rejecting = status === 'REJECTED'

  const confirm = () => {
    const parsed = reasonSchema.safeParse(reason)
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message)
      return
    }
    onConfirm(parsed.data)
  }

  return (
    <ConfirmDialog
      open={status !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReason('')
          setReasonError(undefined)
        }
        onOpenChange(open)
      }}
      title={rejecting ? `Reject ${application.candidateName}?` : `Select ${application.candidateName}?`}
      description={
        <>
          {rejecting
            ? `This ends their application for ${application.jobTitle}.`
            : `This marks them as hired for ${application.jobTitle} and ends the pipeline.`}{' '}
          It can’t be undone.
        </>
      }
      confirmLabel={rejecting ? 'Reject candidate' : 'Select candidate'}
      tone={rejecting ? 'danger' : 'default'}
      pending={pending}
      error={error}
      onConfirm={confirm}
    >
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-[13px] font-medium text-foreground">
          <span>
            Reason <span className="font-normal text-muted-foreground">(optional, kept in the history)</span>
          </span>
        </Label>
        <Textarea
          id={id}
          rows={3}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setReasonError(undefined)
          }}
          aria-invalid={reasonError ? true : undefined}
          placeholder={rejecting ? 'e.g. Needs more Kubernetes experience' : 'e.g. Strong system design round'}
        />
        {reasonError && (
          <p role="alert" className="text-xs font-medium text-danger">
            {reasonError}
          </p>
        )}
      </div>
    </ConfirmDialog>
  )
}
