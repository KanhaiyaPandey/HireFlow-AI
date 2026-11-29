import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { pageParams, type Page, type SortState } from '@/lib/types'

import { toJobRequest, type JobValues } from '../schemas'
import type { Job, JobStatus } from '../types'

export interface JobListParams {
  page: number
  sort: SortState
  query?: string
  status?: string
}

export function useJobs({ page, sort, query, status }: JobListParams) {
  return useQuery({
    queryKey: ['jobs', 'list', { page, sort, query, status }],
    queryFn: () =>
      api
        .get<Page<Job>>('/jobs', { params: { ...pageParams(page, 20, sort), ...(query && { q: query }), ...(status && { status }) } })
        .then((r) => r.data),
    placeholderData: keepPreviousData,
  })
}

/** Jobs for the pipeline's job filter: the 100 most recent, any status. */
export function useJobOptions() {
  return useQuery({
    queryKey: ['jobs', 'options'],
    queryFn: () => api.get<Page<Job>>('/jobs', { params: { size: 100, sort: 'createdAt,desc' } }).then((r) => r.data.content),
    staleTime: 60_000,
  })
}

export function useJob(id: string) {
  return useQuery({
    queryKey: ['jobs', 'detail', id],
    queryFn: () => api.get<Job>(`/jobs/${id}`).then((r) => r.data),
  })
}

/** Jobs feed the dashboard (open jobs, top jobs) as well as their own lists. */
function invalidateJobLists(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['jobs', 'list'] }),
    queryClient.invalidateQueries({ queryKey: ['jobs', 'options'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  ])
}

/** Create (no id) or replace (PUT) a job. The saved job goes straight into the detail cache. */
export function useSaveJob(id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: JobValues) =>
      (id ? api.put<Job>(`/jobs/${id}`, toJobRequest(values)) : api.post<Job>('/jobs', toJobRequest(values))).then((r) => r.data),
    onSuccess: (job) => {
      queryClient.setQueryData(['jobs', 'detail', job.id], job)
      return invalidateJobLists(queryClient)
    },
  })
}

/** Publish, close or reopen. The API returns 409 for a move JobStatus doesn't allow. */
export function useChangeJobStatus(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: JobStatus) => api.patch<Job>(`/jobs/${id}/status`, { status }).then((r) => r.data),
    onSuccess: (job) => {
      queryClient.setQueryData(['jobs', 'detail', job.id], job)
      return invalidateJobLists(queryClient)
    },
  })
}

/** Drafts only. The detail query is removed, not refetched, so the page doesn't flash "not found". */
export function useDeleteJob(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.delete(`/jobs/${id}`),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['jobs', 'detail', id] })
      return invalidateJobLists(queryClient)
    },
  })
}
