import { apiRequest } from '@/lib/client-api'
import type { CollectionHistory, RenewalCandidatesPage, TreasuryCutoffForecast, TreasuryCutoffPreviewInput } from '@/lib/types/forecast'
import type { LoanRecord } from '@/lib/types/lending'
import type { PaginatedResponse } from '@/types'

export function getCollectionHistory() {
  return apiRequest<CollectionHistory>('/api/loans/treasury-cutoff-forecast/history')
}

export function getTreasuryCutoffForecast() {
  return apiRequest<TreasuryCutoffForecast>('/api/loans/treasury-cutoff-forecast')
}

export function previewTreasuryCutoff(input: TreasuryCutoffPreviewInput) {
  return apiRequest<TreasuryCutoffForecast>('/api/loans/treasury-cutoff-forecast/preview', {
    method: 'POST',
    readOnly: true,
    body: JSON.stringify(input),
  })
}

export function getRenewalCandidates(page = 1, itemsPerPage = 20) {
  return apiRequest<RenewalCandidatesPage>(`/api/loans/renewal-candidates?page=${page}&itemsPerPage=${itemsPerPage}`)
}

export function getApprovedPendingLoans(page = 1, itemsPerPage = 20) {
  return apiRequest<PaginatedResponse<LoanRecord>>(
    `/api/loans?status=pending_disbursement&page=${page}&itemsPerPage=${itemsPerPage}`,
  )
}
