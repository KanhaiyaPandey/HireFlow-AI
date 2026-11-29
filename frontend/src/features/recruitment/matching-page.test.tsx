import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { installFakeApi, json } from '@/test/fake-api'
import { renderRoutes } from '@/test/render'

import MatchingPage from './pages/MatchingPage'
import type { Job, JobMatch, JobScreeningSummary } from './types'

const page = <T,>(content: T[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 })

const job = (id: string, title: string, applicationCount: number): Job => ({
  id,
  title,
  description: '',
  requiredSkills: ['Java'],
  preferredSkills: [],
  minExperience: null,
  maxExperience: null,
  employmentType: 'FULL_TIME',
  location: null,
  salaryMin: null,
  salaryMax: null,
  status: 'PUBLISHED',
  publishedAt: null,
  applicationCount,
  createdBy: null,
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
})

const match = (id: string, name: string, extra: Partial<JobMatch>): JobMatch => ({
  applicationId: id,
  candidateId: `c-${id}`,
  candidateName: name,
  candidateEmail: `${id}@example.test`,
  applicationStatus: 'APPLIED',
  appliedAt: '2026-11-28T10:00:00Z',
  latest: null,
  score: null,
  ...extra,
})

const scored = (matchScore: number, requiredMatched: number) => ({
  screeningId: 's',
  matchScore,
  requiredMatched,
  requiredTotal: 4,
  experienceYears: 5.3,
  screenedAt: '2026-11-29T10:00:00Z',
})

const summary = (s: Partial<JobScreeningSummary>): JobScreeningSummary => ({
  jobId: 'j2',
  applicants: 4,
  screened: 2,
  running: 0,
  notScreened: 2,
  ...s,
})

const routes = [{ path: '/app/ai/screening', element: <MatchingPage /> }]

describe('the candidate matching page', () => {
  it("opens the newest job with applicants and shows each applicant's score or state", async () => {
    installFakeApi()
      // Newest first: j1 has no applicants yet, so j2 is shown.
      .on('GET', '/jobs', json(200, page([job('j1', 'Designer', 0), job('j2', 'Java Developer', 4)])))
      .on('GET', '/ai/jobs/j2/screening-summary', json(200, summary({})))
      .on(
        'GET',
        '/ai/jobs/j2/matches',
        json(200, page([
          match('a1', 'Hari High', { score: scored(90, 4), latest: { id: 's1', status: 'COMPLETED' } }),
          match('a2', 'Farah Failed', { score: scored(65, 3), latest: { id: 's2', status: 'FAILED' } }),
          match('a3', 'Ravi Running', { latest: { id: 's3', status: 'PENDING' } }),
          match('a4', 'Nina Never', { applicationStatus: 'SHORTLISTED' }),
        ])),
      )
    renderRoutes(routes, '/app/ai/screening')

    expect(await screen.findByLabelText('Job')).toHaveValue('j2')
    const table = await screen.findByRole('table', { name: 'Applicants to Java Developer, by match score' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(within(rows[0]).getByRole('link', { name: 'Hari High' })).toHaveAttribute('href', '/app/applications/a1')
    expect(within(rows[0]).getByText('90')).toBeInTheDocument()
    expect(within(rows[0]).getByText('4 of 4')).toBeInTheDocument()
    expect(within(rows[1]).getByText('last run failed')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Screening…')).toBeInTheDocument()
    expect(within(rows[3]).getByRole('button', { name: 'Screen Nina Never' })).toBeInTheDocument()
    expect(within(rows[3]).getByText('Shortlisted')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Screen 2 not screened' })).toBeEnabled()
  })

  it('switches jobs from the picker and keeps the choice in the URL', async () => {
    const fake = installFakeApi()
      .on('GET', '/jobs', json(200, page([job('j1', 'Designer', 1), job('j2', 'Java Developer', 4)])))
      .on('GET', '/ai/jobs/j1/screening-summary', json(200, summary({ jobId: 'j1', applicants: 1, screened: 0, notScreened: 1 })))
      .on('GET', '/ai/jobs/j1/matches', json(200, page([match('a9', 'Dev Designer', {})])))
      .on('GET', '/ai/jobs/j2/screening-summary', json(200, summary({})))
      .on('GET', '/ai/jobs/j2/matches', json(200, page([match('a1', 'Hari High', { score: scored(90, 4) })])))
    const { router } = renderRoutes(routes, '/app/ai/screening')

    expect(await screen.findByRole('link', { name: 'Dev Designer' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Job'), 'j2')

    expect(await screen.findByRole('link', { name: 'Hari High' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?jobId=j2')
    expect(fake.calls).toContain('GET /ai/jobs/j2/matches')
  })

  it('screens everyone not yet screened with one click', async () => {
    let current = summary({})
    const fake = installFakeApi()
      .on('GET', '/jobs', json(200, page([job('j2', 'Java Developer', 4)])))
      .on('GET', '/ai/jobs/j2/screening-summary', () => ({ status: 200, data: current }))
      .on('GET', '/ai/jobs/j2/matches', json(200, page([match('a4', 'Nina Never', {})])))
      .on('POST', '/ai/jobs/j2/screenings', () => {
        current = summary({ running: 2, notScreened: 0 })
        return { status: 202, data: { started: 2, noText: 0, overQuota: 0, moreWaiting: false } }
      })
    renderRoutes(routes, '/app/ai/screening')

    await userEvent.click(await screen.findByRole('button', { name: 'Screen 2 not screened' }))

    expect(await screen.findByRole('button', { name: 'Everyone is screened' })).toBeDisabled()
    expect(screen.getByText('2 running now')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c === 'POST /ai/jobs/j2/screenings')).toHaveLength(1)
  })

  it('teaches what to do when the company has no jobs', async () => {
    installFakeApi().on('GET', '/jobs', json(200, page([])))
    renderRoutes(routes, '/app/ai/screening')
    expect(await screen.findByText('No jobs yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New job' })).toHaveAttribute('href', '/app/jobs/new')
  })
})
