import { FileText, Upload, X } from 'lucide-react'
import { useId, useState, type DragEvent } from 'react'

import { cn } from '@/lib/utils'

interface FileDropzoneProps {
  file: File | null
  onChange: (file: File | null) => void
  /** e.g. "application/pdf" (a hint for the picker; the server checks the real type). */
  accept: string
  /** Shown under the prompt, e.g. "PDF, up to 5 MB". */
  hint: string
  label: string
  error?: string
  disabled?: boolean
}

/** Pick or drop one file. Client checks are only for a quick answer; the API validates the content. */
export function FileDropzone({ file, onChange, accept, hint, label, error, disabled }: FileDropzoneProps) {
  const id = useId()
  const [dragging, setDragging] = useState(false)

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    if (!disabled && event.dataTransfer.files[0]) onChange(event.dataTransfer.files[0])
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-card text-primary ring-1 ring-border">
          <FileText className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
          <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={disabled}
          aria-label={`Remove ${file.name}`}
          className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div>
      <label
        htmlFor={id}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors duration-150',
          dragging ? 'border-primary bg-accent' : 'border-border-strong bg-card hover:bg-muted/50',
          error && 'border-destructive',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <Upload className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="mt-2 text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 text-xs text-muted-foreground">Drop it here or click to choose · {hint}</span>
        <input
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          className="sr-only"
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      </label>
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
