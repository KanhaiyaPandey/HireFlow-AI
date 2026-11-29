import { describe, expect, it } from 'vitest'

import { experienceRange, salaryRange } from './pipeline'
import { jobSchema, jobValuesOf, toJobRequest, type JobValues } from './schemas'

const valid: JobValues = {
  ...jobValuesOf(),
  title: 'Java Developer',
  description: 'Build APIs',
  requiredSkills: ['Java'],
  employmentType: 'FULL_TIME',
}

const errorsOf = (values: JobValues) => {
  const result = jobSchema.safeParse(values)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]))
}

describe('jobSchema (mirrors JobRequest)', () => {
  it('accepts a minimal job', () => {
    expect(errorsOf(valid)).toEqual({})
  })

  it('needs a title, description, type and at least one required skill', () => {
    expect(errorsOf(jobValuesOf())).toMatchObject({
      title: 'Enter a job title',
      description: 'Describe the role',
      requiredSkills: 'Add at least one required skill',
      employmentType: 'Choose an employment type',
    })
  })

  it('checks number formats and that each max is at least its min', () => {
    expect(errorsOf({ ...valid, minExperience: '2.5' })).toHaveProperty('minExperience')
    expect(errorsOf({ ...valid, maxExperience: '51' })).toHaveProperty('maxExperience')
    expect(errorsOf({ ...valid, minExperience: '5', maxExperience: '3' })).toEqual({ maxExperience: 'Must be at least the minimum' })
    expect(errorsOf({ ...valid, salaryMin: '-1' })).toHaveProperty('salaryMin')
    expect(errorsOf({ ...valid, salaryMin: '10.123' })).toHaveProperty('salaryMin')
    expect(errorsOf({ ...valid, salaryMin: '900000', salaryMax: '800000' })).toEqual({ salaryMax: 'Must be at least the minimum' })
    expect(errorsOf({ ...valid, minExperience: '3', maxExperience: '3', salaryMin: '1200000.50', salaryMax: '1200000.50' })).toEqual({})
  })

  it('turns blanks into nulls and years into numbers, keeping salaries exact', () => {
    expect(toJobRequest({ ...valid, location: '  ', minExperience: '2', salaryMax: '1800000.10' })).toEqual({
      title: 'Java Developer',
      description: 'Build APIs',
      requiredSkills: ['Java'],
      preferredSkills: [],
      minExperience: 2,
      maxExperience: null,
      employmentType: 'FULL_TIME',
      location: null,
      salaryMin: null,
      salaryMax: '1800000.10',
    })
  })
})

describe('job fact formatting', () => {
  it('describes experience ranges', () => {
    expect(experienceRange(2, 5)).toBe('2–5 years')
    expect(experienceRange(1, 1)).toBe('1 year')
    expect(experienceRange(3, null)).toBe('3+ years')
    expect(experienceRange(null, 2)).toBe('Up to 2 years')
    expect(experienceRange(null, null)).toBeNull()
  })

  it('describes salary ranges in Indian digit grouping', () => {
    expect(salaryRange(1200000, 1800000)).toBe('12,00,000 – 18,00,000')
    expect(salaryRange(500000, null)).toBe('From 5,00,000')
    expect(salaryRange(null, null)).toBeNull()
  })
})
