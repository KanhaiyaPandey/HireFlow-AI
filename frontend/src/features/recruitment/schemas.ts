import { z } from 'zod'

import type { EmploymentType, Job } from './types'

/** Mirrors recruitment.dto.JobRequest. Number fields are strings in the form; '' means "not set". */

const skills = z.array(z.string().trim().min(1).max(60, 'Keep each skill under 60 characters')).max(30, 'Up to 30 skills')

/** '' or a whole number between 0 and 50. */
const years = z
  .string()
  .trim()
  .refine((value) => value === '' || (/^\d+$/.test(value) && Number(value) <= 50), 'Enter whole years from 0 to 50')

/** '' or a non-negative amount with at most 10 digits before and 2 after the point (@Digits(10, 2)). */
const amount = z
  .string()
  .trim()
  .refine((value) => value === '' || /^\d{1,10}(\.\d{1,2})?$/.test(value), 'Enter an amount like 1200000 or 1200000.50')

export const jobSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a job title').max(255, 'Keep it under 255 characters'),
    description: z.string().trim().min(1, 'Describe the role').max(20_000, 'Keep it under 20,000 characters'),
    requiredSkills: skills.min(1, 'Add at least one required skill'),
    preferredSkills: skills,
    minExperience: years,
    maxExperience: years,
    employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP'], 'Choose an employment type'),
    location: z.string().trim().max(255, 'Keep it under 255 characters'),
    salaryMin: amount,
    salaryMax: amount,
  })
  // Same cross-field rules as JobRequest's @AssertTrue methods, reported on the "max" field.
  .refine((v) => v.minExperience === '' || v.maxExperience === '' || Number(v.maxExperience) >= Number(v.minExperience), {
    path: ['maxExperience'],
    message: 'Must be at least the minimum',
  })
  .refine((v) => v.salaryMin === '' || v.salaryMax === '' || Number(v.salaryMax) >= Number(v.salaryMin), {
    path: ['salaryMax'],
    message: 'Must be at least the minimum',
  })

export type JobValues = z.infer<typeof jobSchema>

export function jobValuesOf(job?: Job): JobValues {
  const text = (value: number | null) => (value === null ? '' : String(value))
  return {
    title: job?.title ?? '',
    description: job?.description ?? '',
    requiredSkills: job?.requiredSkills ?? [],
    preferredSkills: job?.preferredSkills ?? [],
    minExperience: text(job?.minExperience ?? null),
    maxExperience: text(job?.maxExperience ?? null),
    employmentType: job?.employmentType ?? ('' as EmploymentType),
    location: job?.location ?? '',
    salaryMin: text(job?.salaryMin ?? null),
    salaryMax: text(job?.salaryMax ?? null),
  }
}

/** Form values → JobRequest: blank optional fields become null, numbers become numbers. */
export function toJobRequest(values: JobValues) {
  const number = (value: string) => (value.trim() === '' ? null : Number(value))
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    requiredSkills: values.requiredSkills,
    preferredSkills: values.preferredSkills,
    minExperience: number(values.minExperience),
    maxExperience: number(values.maxExperience),
    employmentType: values.employmentType,
    location: values.location.trim() === '' ? null : values.location.trim(),
    // Sent as strings so a value like 1200000.10 reaches BigDecimal exactly.
    salaryMin: values.salaryMin.trim() === '' ? null : values.salaryMin.trim(),
    salaryMax: values.salaryMax.trim() === '' ? null : values.salaryMax.trim(),
  }
}

/** Mirrors application.dto.SourcedCandidateForm plus the resume file part. */
export const sourcedCandidateSchema = z.object({
  name: z.string().trim().min(1, 'Enter their full name').max(255, 'Keep it under 255 characters'),
  email: z.string().trim().min(1, 'Enter their email').max(255).pipe(z.email('Enter a valid email address')),
  phone: z
    .string()
    .trim()
    .max(30, 'Keep it under 30 characters')
    .regex(/^[0-9+()\- ]*$/, 'Use only digits, spaces and + ( ) -'),
  file: z
    .instanceof(File, { message: 'Attach their resume' })
    .nullable()
    .refine((file) => file !== null, 'Attach their resume')
    .refine((file) => file === null || file.size <= 5 * 1024 * 1024, 'The resume must be 5 MB or smaller'),
})

/** What the form holds (no file yet is `null`)... */
export type SourcedCandidateInput = z.input<typeof sourcedCandidateSchema>
/** ...and what it submits once valid (a file is attached). */
export type SourcedCandidateValues = z.output<typeof sourcedCandidateSchema>

/** Mirrors application.dto.AddNoteRequest */
export const noteSchema = z.object({
  body: z.string().trim().min(1, 'Write a note first').max(5000, 'Keep it under 5,000 characters'),
})

/** ChangeApplicationStatusRequest.reason */
export const reasonSchema = z.string().trim().max(500, 'Keep it under 500 characters')
