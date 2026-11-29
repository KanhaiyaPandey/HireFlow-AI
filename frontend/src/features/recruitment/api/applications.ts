import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { api, API_BASE_URL } from '@/lib/api'
import { pageParams, type Page, type SortState } from '@/lib/types'

import { PIPELINE } from '../pipeline'
import type { SourcedCandidateValues } from '../schemas'
import type { Application, ApplicationStatus, Note, ResumeLink, StatusHistoryEntry } from '../types'

export interface ApplicationListParams {
  page: number
  size?: number
  sort: SortState
  query?: string
  status?: string
  jobId?: string
  candidateId?: string
}

function fetchApplications({ page, size = 20, sort, query, status, jobId, candidateId }: ApplicationListParams) {
  return api
    .get<Page<Application>>('/applications', {
      params: {
        ...pageParams(page, size, sort),
        ...(query && { q: query }),
        ...(status && { status }),
        ...(jobId && { jobId }),
        ...(candidateId && { candidateId }),
      },
    })
    .then((r) => r.data)
}

export function useApplications(params: ApplicationListParams, enabled = true) {
  return useQuery({
    queryKey: ['applications', 'list', params],
    queryFn: () => fetchApplications(params),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** Cards per board column. A column with more shows "n more" and a link to the list view. */
export const BOARD_COLUMN_SIZE = 50

/**
 * The pipeline board: one query per status, most recently moved first. Separate queries keep each
 * column's total exact and let one column fail without blanking the board.
 */
export function usePipelineBoard({ query, jobId }: { query?: string; jobId?: string }) {
  return useQueries({
    queries: PIPELINE.map((status) => {
      const params: ApplicationListParams = { page: 0, size: BOARD_COLUMN_SIZE, sort: { key: 'updatedAt', direction: 'desc' }, query, status, jobId }
      return {
        queryKey: ['applications', 'list', params],
        queryFn: () => fetchApplications(params),
        placeholderData: keepPreviousData,
      }
    }),
  })
}

export function useApplication(id: string) {
  return useQuery({
    queryKey: ['applications', 'detail', id],
    queryFn: () => api.get<Application>(`/applications/${id}`).then((r) => r.data),
  })
}

export function useApplicationHistory(id: string) {
  return useQuery({
    queryKey: ['applications', 'history', id],
    queryFn: () => api.get<StatusHistoryEntry[]>(`/applications/${id}/history`).then((r) => r.data),
  })
}

export function useApplicationNotes(id: string) {
  return useQuery({
    queryKey: ['applications', 'notes', id],
    queryFn: () => api.get<Note[]>(`/applications/${id}/notes`).then((r) => r.data),
  })
}

/** Applications change job counts, the candidate directory and the dashboard too. */
function invalidateRecruitment(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['applications'] }),
    queryClient.invalidateQueries({ queryKey: ['jobs'] }),
    queryClient.invalidateQueries({ queryKey: ['candidates'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['ai'] }), // the matching dashboard shows each stage
  ])
}

export interface StatusChange {
  id: string
  status: ApplicationStatus
  reason?: string
}

/** Any application, so the board can move cards with one hook. 409 if the pipeline forbids the move. */
export function useChangeApplicationStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status, reason }: StatusChange) =>
      api.patch<Application>(`/applications/${id}/status`, { status, reason: reason?.trim() || null }).then((r) => r.data),
    onSuccess: (application) => {
      queryClient.setQueryData(['applications', 'detail', application.id], application)
      return invalidateRecruitment(queryClient)
    },
  })
}

export function useAddNote(applicationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => api.post<Note>(`/applications/${applicationId}/notes`, { body: body.trim() }).then((r) => r.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['applications', 'notes', applicationId] }),
  })
}

/** A recruiter adds someone to a job from their resume (multipart: name, email, phone, file). */
export function useSourceCandidate(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: SourcedCandidateValues) => {
      const form = new FormData()
      form.append('name', values.name.trim())
      form.append('email', values.email.trim())
      if (values.phone.trim()) form.append('phone', values.phone.trim())
      form.append('file', values.file)
      // Axios sets the multipart boundary itself when the body is FormData.
      return api.post<Application>(`/jobs/${jobId}/sourced-applications`, form).then((r) => r.data)
    },
    onSuccess: () => invalidateRecruitment(queryClient),
  })
}

/**
 * Downloads a resume. The API hands out a signed link that works for a few minutes (the access token
 * lives in memory, so a plain <a href> couldn't authenticate); the browser then fetches the file
 * itself. Local links are relative to the API, Cloudinary links absolute.
 */
export function useDownloadResume() {
  return useMutation({
    mutationFn: (resumeId: string) => api.get<ResumeLink>(`/resumes/${resumeId}/link`).then((r) => r.data),
    onSuccess: (link) => {
      const apiOrigin = new URL(API_BASE_URL, window.location.origin)
      const anchor = document.createElement('a')
      anchor.href = new URL(link.url, apiOrigin).toString()
      anchor.rel = 'noopener'
      anchor.download = link.fileName
      anchor.click()
    },
  })
}
