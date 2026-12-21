import { LendingReports } from '@/modules/reports'
import { buildDashboardOverviewData } from '@/modules/dashboard'
import { authorizedBackendRequestWithCurrentAccess } from '@/lib/server/backend'
import type { LoanDashboardSummary } from '@/lib/types/lending'

export default async function ReportsPage() {
  const summary = await authorizedBackendRequestWithCurrentAccess<LoanDashboardSummary>(
    '/loans/dashboard-summary',
  ).catch(() => null)
  const { currentYear, profitGrowthYearOptions, summary: metrics } = buildDashboardOverviewData({ summary })

  return (
    <LendingReports
      currentYear={currentYear}
      fallbackCurrency={metrics.currency}
      yearOptions={profitGrowthYearOptions}
    />
  )
}
