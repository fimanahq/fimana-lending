'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  getMonthlyReportRevision,
  subscribeMonthlyReports,
} from '@/lib/monthly-report-cache'
import type { DashboardMonthlyProfitResponse } from '@/lib/types/lending'
import { getDashboardMonthlyProfit } from '@/services/dashboard'

export function useMonthlyReport<T extends { year: number }>(
  year: number,
  data: T | null,
  build: (response: DashboardMonthlyProfitResponse) => T,
) {
  const revision = useSyncExternalStore(subscribeMonthlyReports, getMonthlyReportRevision, () => 0)
  const [reports, setReports] = useState(() => new Map<number, { data: T; revision: number }>(
    data ? [[data.year, { data, revision }]] : [],
  ))
  const [error, setError] = useState<string | null>(null)
  const cached = reports.get(year)

  useEffect(() => {
    if (data) {
      setReports((current) => new Map(current).set(data.year, { data, revision: getMonthlyReportRevision() }))
    }
  }, [data])

  useEffect(() => {
    setError(null)
    if (cached?.revision === revision) {
      return
    }

    let active = true
    void getDashboardMonthlyProfit(year)
      .then((response) => {
        if (active && revision === getMonthlyReportRevision()) {
          const next = build(response)
          setReports((current) => new Map(current).set(year, { data: next, revision }))
        }
      })
      .catch((caught: unknown) => {
        if (active && revision === getMonthlyReportRevision()) {
          setError(caught instanceof Error ? caught.message : 'Unable to load monthly report')
        }
      })

    return () => {
      active = false
    }
  }, [build, cached, revision, year])

  return { activeData: cached?.data ?? null, error, isLoading: !cached && !error }
}
