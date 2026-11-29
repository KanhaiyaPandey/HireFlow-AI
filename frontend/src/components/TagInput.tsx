import { X } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'

import { cn } from '@/lib/utils'

interface TagInputProps {
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  /** Most tags allowed (the API caps skill lists at 30). */
  max?: number
  /** Longest tag allowed (the API caps skills at 60 characters). */
  maxLength?: number
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * A list of short values, e.g. skills: type and press Enter or comma to add, Backspace on an empty
 * field removes the last one. Duplicates are ignored regardless of case, as the backend does.
 */
export function TagInput({ value, onChange, placeholder, max = 30, maxLength = 60, id, ...aria }: TagInputProps) {
  const [draft, setDraft] = useState('')

  const add = (raw: string) => {
    const tag = raw.trim().slice(0, maxLength)
    setDraft('')
    if (!tag || value.length >= max || value.some((existing) => existing.toLowerCase() === tag.toLowerCase())) return
    onChange([...value, tag])
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(draft)
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  const full = value.length >= max

  return (
    <div
      className={cn(
        'flex min-h-control w-full flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2 py-1.5 transition-colors duration-150 hover:border-subtle focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20',
        aria['aria-invalid'] && 'border-destructive ring-3 ring-destructive/20',
      )}
    >
      {value.map((tag) => (
        <span key={tag} className="inline-flex h-7 items-center gap-1 rounded-md bg-accent pr-1 pl-2.5 text-[13px] font-medium text-accent-foreground">
          {tag}
          <button
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            aria-label={`Remove ${tag}`}
            className="grid size-5 place-items-center rounded text-accent-foreground/70 transition-colors hover:bg-primary/10 hover:text-accent-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft && add(draft)}
        disabled={full}
        placeholder={full ? `Up to ${max}` : value.length ? 'Add another' : placeholder}
        className="h-7 min-w-32 flex-1 bg-transparent px-1 text-base text-foreground outline-none placeholder:text-subtle md:text-sm"
        {...aria}
      />
    </div>
  )
}
