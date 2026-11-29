import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { installFakeApi, json, problem } from '@/test/fake-api'
import { renderRoutes } from '@/test/render'

import ApplicationDetailPage from './pages/ApplicationDetailPage'
import ApplicationsPage from './pages/ApplicationsPage'
import JobDetailPage from './pages/JobDetailPage'
import JobFormPage from './pages/JobFormPage'
import type { Application, ApplicationStatus, Job } from './types'

const page = <T,>(content: T[], totalElements = content.length) => ({ content, page: 0, size: 20, totalElements, totalPages: 1 })

const job: Job = {
  id: 'j1',
  title: 'Java Developer',
  description: 'Build APIs.',
  requiredSkills: ['Java', 'Spring Boot'],
  preferredSkills: [],
  minExperience: 2,
  maxExperience: null,
  employmentType: 'FULL_TIME',
  location: 'Pune',
  salaryMin: null,
  salaryMax: null,
  status: 'DRAFT',
  publishedAt: null,
  applicationCount: 0,
  createdBy: 'u1',
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
}

const application = (status: ApplicationStatus, allowedNextStatuses: ApplicationStatus[], id = 'a1'): Application => ({
  id,
  jobId: 'j1',
  jobTitle: 'Java Developer',
  candidateId: 'c1',
  candidateName: 'Priya Nair',
  candidateEmail: 'priya@example.test',
  resumeId: 'r1',
  status,
  source: 'CANDIDATE',
  appliedAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
  allowedNextStatuses,
})

const routes = [
  { path: '/app/jobs/new', element: <JobFormPage /> },
  { path: '/app/jobs/:id/edit', element: <JobFormPage /> },
  { path: '/app/jobs/:id', element: <JobDetailPage /> },
  { path: '/app/applications', element: <ApplicationsPage /> },
  { path: '/app/applications/:id', element: <ApplicationDetailPage /> },
]

describe('creating a job', () => {
  it('validates, sends JobRequest with skills as tags, and opens the new draft', async () => {
    let body: unknown
    const fake = installFakeApi()
      .on('POST', '/jobs', (config) => {
        body = JSON.parse(config.data as string)
        return { status: 201, data: job }
      })
      .on('GET', '/jobs/j1', json(200, job))
      .on('GET', '/applications', json(200, page([])))
    renderRoutes(routes, '/app/jobs/new')

    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('Add at least one required skill')).toBeInTheDocument()
    expect(fake.calls).not.toContain('POST /jobs')

    await userEvent.type(screen.getByLabelText('Job title'), 'Java Developer')
    await userEvent.selectOptions(screen.getByLabelText('Employment type'), 'FULL_TIME')
    await userEvent.type(screen.getByLabelText('Location', { exact: false }), 'Pune')
    await userEvent.type(screen.getByLabelText('Description'), 'Build APIs.')
    await userEvent.type(screen.getByLabelText('Required skills'), 'Java{Enter}Spring Boot,')
    await userEvent.type(screen.getByLabelText('Minimum experience (years)', { exact: false }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))

    expect(await screen.findByRole('heading', { name: 'Java Developer' })).toBeInTheDocument()
    expect(body).toEqual({
      title: 'Java Developer',
      description: 'Build APIs.',
      requiredSkills: ['Java', 'Spring Boot'],
      preferredSkills: [],
      minExperience: 2,
      maxExperience: null,
      employmentType: 'FULL_TIME',
      location: 'Pune',
      salaryMin: null,
      salaryMax: null,
    })
  })

  it('shows the API field error next to the field', async () => {
    installFakeApi().on('POST', '/jobs', problem(400, 'Validation failed', [{ field: 'title', message: 'size must be between 0 and 255' }]))
    renderRoutes(routes, '/app/jobs/new')

    await userEvent.type(screen.getByLabelText('Job title'), 'X')
    await userEvent.selectOptions(screen.getByLabelText('Employment type'), 'CONTRACT')
    await userEvent.type(screen.getByLabelText('Description'), 'Y')
    await userEvent.type(screen.getByLabelText('Required skills'), 'Go{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))

    expect(await screen.findByText('Size must be between 0 and 255')).toBeInTheDocument()
  })

  it("explains that closed jobs can't be edited instead of showing the form", async () => {
    installFakeApi().on('GET', '/jobs/j1', json(200, { ...job, status: 'CLOSED' }))
    renderRoutes(routes, '/app/jobs/j1/edit')
    expect(await screen.findByText("Closed jobs can't be edited")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })
})

describe('job lifecycle', () => {
  it('publishes a draft and then offers Close instead', async () => {
    let sent: unknown
    installFakeApi()
      .on('GET', '/jobs/j1', json(200, job))
      .on('GET', '/applications', json(200, page([])))
      .on('PATCH', '/jobs/j1/status', (config) => {
        sent = JSON.parse(config.data as string)
        return { status: 200, data: { ...job, status: 'PUBLISHED', publishedAt: '2026-11-29T10:00:00Z' } }
      })
    renderRoutes(routes, '/app/jobs/j1')

    expect(await screen.findByRole('button', { name: 'Delete draft' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    expect(await screen.findByRole('button', { name: 'Close job' })).toBeInTheDocument()
    expect(sent).toEqual({ status: 'PUBLISHED' })
    expect(screen.queryByRole('button', { name: 'Delete draft' })).not.toBeInTheDocument()
  })
})

describe('moving an application', () => {
  it('offers exactly the moves the API allows', async () => {
    installFakeApi()
      .on('GET', '/applications/a1', json(200, application('SCREENING', ['SHORTLISTED', 'REJECTED'])))
      .on('GET', '/applications/a1/history', json(200, []))
      .on('GET', '/applications/a1/notes', json(200, []))
    renderRoutes(routes, '/app/applications/a1')

    expect(await screen.findByRole('button', { name: 'Shortlist' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start screening' })).not.toBeInTheDocument()
  })

  it('moves forward at once, then asks before rejecting and sends the reason', async () => {
    const bodies: unknown[] = []
    let current = application('APPLIED', ['SCREENING', 'SHORTLISTED', 'REJECTED'])
    installFakeApi()
      .on('GET', '/applications/a1', () => ({ status: 200, data: current }))
      .on('GET', '/applications/a1/history', json(200, []))
      .on('GET', '/applications/a1/notes', json(200, []))
      .on('PATCH', '/applications/a1/status', (config) => {
        const body = JSON.parse(config.data as string)
        bodies.push(body)
        current = body.status === 'SHORTLISTED' ? application('SHORTLISTED', ['INTERVIEW_SCHEDULED', 'REJECTED']) : application('REJECTED', [])
        return { status: 200, data: current }
      })
    renderRoutes(routes, '/app/applications/a1')

    await userEvent.click(await screen.findByRole('button', { name: 'Shortlist' }))
    expect(await screen.findByRole('button', { name: 'Mark interview scheduled' })).toBeInTheDocument()
    expect(bodies).toEqual([{ status: 'SHORTLISTED', reason: null }])

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(bodies).toHaveLength(1) // nothing sent until confirmed
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Needs more Spring experience')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject candidate' }))

    expect(await screen.findAllByText('Rejected')).not.toHaveLength(0)
    expect(bodies[1]).toEqual({ status: 'REJECTED', reason: 'Needs more Spring experience' })
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument()
  })

  it('keeps the dialog open with the reason when the API refuses the move', async () => {
    installFakeApi()
      .on('GET', '/applications/a1', json(200, application('INTERVIEW_SCHEDULED', ['SHORTLISTED', 'SELECTED', 'REJECTED'])))
      .on('GET', '/applications/a1/history', json(200, []))
      .on('GET', '/applications/a1/notes', json(200, []))
      .on('PATCH', '/applications/a1/status', problem(409, 'A REJECTED application cannot be moved to SELECTED'))
    renderRoutes(routes, '/app/applications/a1')

    await userEvent.click(await screen.findByRole('button', { name: 'Select' }))
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Select candidate' }))
    expect(await within(dialog).findByText('A REJECTED application cannot be moved to SELECTED')).toBeInTheDocument()
  })
})

describe('the pipeline board', () => {
  it('asks for each stage separately, shows counts and cards, and links to the overflow', async () => {
    const statuses: string[] = []
    installFakeApi()
      .on('GET', '/jobs', json(200, page([job])))
      .on('GET', '/applications', (config) => {
        const status = (config.params as { status: string }).status
        statuses.push(status)
        if (status === 'APPLIED') return { status: 200, data: page([application('APPLIED', ['SCREENING', 'REJECTED'])], 51) }
        return { status: 200, data: page([]) }
      })
    renderRoutes(routes, '/app/applications')

    const applied = await screen.findByRole('region', { name: 'Applied' })
    expect(await within(applied).findByRole('link', { name: 'Priya Nair' })).toHaveAttribute('href', '/app/applications/a1')
    expect(within(applied).getByLabelText('51 applications')).toBeInTheDocument()
    expect(within(applied).getByRole('link', { name: '50 more in the list view' })).toHaveAttribute(
      'href',
      '/app/applications?view=list&status=APPLIED',
    )
    expect(within(screen.getByRole('region', { name: 'Rejected' })).getByText('No one here')).toBeInTheDocument()
    expect([...statuses].sort()).toEqual(['APPLIED', 'INTERVIEW_SCHEDULED', 'REJECTED', 'SCREENING', 'SELECTED', 'SHORTLISTED'])
  })

  it('teaches what to do when there are no applications at all', async () => {
    installFakeApi()
      .on('GET', '/jobs', json(200, page([])))
      .on('GET', '/applications', json(200, page([])))
    renderRoutes(routes, '/app/applications')
    expect(await screen.findByText('No applications yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to jobs' })).toBeInTheDocument()
  })
})
