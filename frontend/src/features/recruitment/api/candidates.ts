import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { pageParams, type Page, type SortState } from '@/lib/types'

import type { Candidate } from '../types'

/** People who applied to (or were sourced for) one of the company's jobs. */
export function useCandidates({ page, sort, query }: { page: number; sort: SortState; query?: string }) {
  return useQuery({
    queryKey: ['candidates', 'list', { page, sort, query }],
    queryFn: () =>
      api
        .get<Page<Candidate>>('/candidates', { params: { ...pageParams(page, 20, sort), ...(query && { q: query }) } })
        .then((r) => r.data),
    placeholderData: keepPreviousData,
  })
}

export function useCandidate(id: string) {
  return useQuery({
    queryKey: ['candidates', 'detail', id],
    queryFn: () => api.get<Candidate>(`/candidates/${id}`).then((r) => r.data),
  })
}
