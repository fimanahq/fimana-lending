import { apiRequest } from '@/lib/client-api'
import { getMonthlyReportRevision } from '@/lib/monthly-report-cache'
import type { DashboardMonthlyProfitDetailResponse, DashboardMonthlyProfitResponse } from '@/lib/types/lending'

const monthlyProfitRequests = new Map<string, Promise<DashboardMonthlyProfitResponse>>()

export function getDashboardMonthlyProfit(year: number) {
  // Never join a request started before a successful change or history restore.
  const key = `${getMonthlyReportRevision()}:${year}`
  const inFlight = monthlyProfitRequests.get(key)
  if (inFlight) {
    return inFlight
  }

  const request = apiRequest<DashboardMonthlyProfitResponse>(`/api/dashboard/profit-by-month?year=${encodeURIComponent(year)}`)
  monthlyProfitRequests.set(key, request)
  const clearRequest = () => {
    if (monthlyProfitRequests.get(key) === request) {
      monthlyProfitRequests.delete(key)
    }
  }
  void request.then(clearRequest, clearRequest)
  return request
}

export function getDashboardMonthlyProfitDetails(year: number, month: number) {
  const query = new URLSearchParams({
    year: String(year),
    month: String(month),
  })
  return apiRequest<DashboardMonthlyProfitDetailResponse>(`/api/dashboard/profit-by-month/details?${query.toString()}`)
}
