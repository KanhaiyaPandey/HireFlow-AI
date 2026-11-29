import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { pageParams, type Page, type SortState } from '@/lib/types'

import type { BulkScreeningResult, JobMatch, JobScreeningSummary, Screening } from '../types'

/** How often to ask again while a screening runs (docs/architecture.md §8.3: the client polls). */
export const SCREENING_POLL_MS = 2000

/** An application's screenings, newest first. Polls while the newest one is still PENDING. */
export function useScreenings(applicationId: string) {
  return useQuery({
    queryKey: ['applications', 'screenings', applicationId],
    queryFn: () => api.get<Screening[]>(`/applications/${applicationId}/screenings`).then((r) => r.data),
    refetchInterval: (query) => (query.state.data?.[0]?.status === 'PENDING' ? SCREENING_POLL_MS : false),
  })
}

/** Answers 202 with a PENDING screening (or the one already running); 422 for a resume without text, 429 over quota. */
export function useStartScreening(applicationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<Screening>(`/applications/${applicationId}/screenings`).then((r) => r.data),
    onSuccess: (screening) => {
      const key = ['applications', 'screenings', applicationId]
      // Show it as running straight away; polling takes over from here.
      queryClient.setQueryData<Screening[]>(key, (previous = []) => [screening, ...previous.filter((s) => s.id !== screening.id)])
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: ['ai'] }), // the matching dashboard
      ])
    },
  })
}

/** How many of a job's applicants are screened; polls while any screening runs. */
export function useScreeningSummary(jobId: string | undefined) {
  return useQuery({
    queryKey: ['ai', 'summary', jobId],
    queryFn: () => api.get<JobScreeningSummary>(`/ai/jobs/${jobId}/screening-summary`).then((r) => r.data),
    enabled: Boolean(jobId),
    refetchInterval: (query) => ((query.state.data?.running ?? 0) > 0 ? SCREENING_POLL_MS : false),
  })
}

export interface JobMatchParams {
  jobId: string | undefined
  page: number
  sort: SortState
  query?: string
  /** Poll while screenings for this job are running, so scores appear as they finish. */
  live: boolean
}

/** A job's applicants with their newest score, best match first by default. */
export function useJobMatches({ jobId, page, sort, query, live }: JobMatchParams) {
  return useQuery({
    queryKey: ['ai', 'matches', jobId, { page, sort, query }],
    queryFn: () =>
      api
        .get<Page<JobMatch>>(`/ai/jobs/${jobId}/matches`, { params: { ...pageParams(page, 20, sort), ...(query && { q: query }) } })
        .then((r) => r.data),
    enabled: Boolean(jobId),
    placeholderData: keepPreviousData,
    refetchInterval: live ? SCREENING_POLL_MS : false,
  })
}

/** Screens the job's applicants that have no completed or running screening (up to 50, within the quota). */
export function useScreenJob(jobId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<BulkScreeningResult>(`/ai/jobs/${jobId}/screenings`).then((r) => r.data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ai'] }),
        queryClient.invalidateQueries({ queryKey: ['applications', 'screenings'] }),
      ]),
  })
}
