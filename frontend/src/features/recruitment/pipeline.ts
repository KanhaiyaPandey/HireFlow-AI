import type { ApplicationStatus, EmploymentType } from './types'

/** Board columns, in pipeline order (docs/architecture.md §9). */
export const PIPELINE: ApplicationStatus[] = ['APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'SELECTED', 'REJECTED']

/** SELECTED and REJECTED end the pipeline: the API refuses any move out of them. */
export const FINAL_STATUSES: ReadonlySet<ApplicationStatus> = new Set(['SELECTED', 'REJECTED'])

/**
 * The verb for moving *to* a status. Which moves are offered never comes from here: the API sends
 * `allowedNextStatuses`, so ApplicationStatus.java stays the only copy of the rules.
 */
export function moveLabel(to: ApplicationStatus, from: ApplicationStatus): string {
  switch (to) {
    case 'SCREENING':
      return 'Start screening'
    case 'SHORTLISTED':
      return from === 'INTERVIEW_SCHEDULED' ? 'Back to shortlisted' : 'Shortlist'
    case 'INTERVIEW_SCHEDULED':
      return 'Mark interview scheduled'
    case 'SELECTED':
      return 'Select'
    case 'REJECTED':
      return 'Reject'
    case 'APPLIED':
      return 'Applied'
  }
}

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: 'FULL_TIME', label: 'Full time' },
  { value: 'PART_TIME', label: 'Part time' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'INTERNSHIP', label: 'Internship' },
]

export function employmentTypeLabel(type: EmploymentType): string {
  return EMPLOYMENT_TYPES.find((option) => option.value === type)?.label ?? type
}

/** "2–5 years", "3+ years", "Up to 2 years", or null when neither bound is set. */
export function experienceRange(min: number | null, max: number | null): string | null {
  const years = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`
  if (min !== null && max !== null) return min === max ? years(min) : `${min}–${years(max)}`
  if (min !== null) return `${min}+ years`
  if (max !== null) return `Up to ${years(max)}`
  return null
}

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

/** The job stores plain amounts (no currency or period), so the UI shows them as entered. */
export function salaryRange(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) return min === max ? money.format(min) : `${money.format(min)} – ${money.format(max)}`
  if (min !== null) return `From ${money.format(min)}`
  if (max !== null) return `Up to ${money.format(max)}`
  return null
}
