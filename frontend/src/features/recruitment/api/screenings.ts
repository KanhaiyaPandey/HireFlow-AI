import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'

import type { Screening } from '../types'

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
      return queryClient.invalidateQueries({ queryKey: key })
    },
  })
}
