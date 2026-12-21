'use client'

import { DashboardMonthlyReceivables } from '@/components/dashboard/dashboard-monthly-receivables'
import { DashboardProfitGrowth } from '@/components/dashboard/dashboard-profit-growth'
import { Tabs } from '@/components/shared'

export function LendingReports(props: {
  currentYear: number
  fallbackCurrency: string
  yearOptions: number[]
}) {
  return (
    <Tabs
      label="Lending reports"
      items={[
        {
          value: 'profit-growth',
          label: 'Profit Growth',
          content: <DashboardProfitGrowth {...props} data={null} />,
        },
        {
          value: 'receivables',
          label: 'Receivables',
          content: <DashboardMonthlyReceivables {...props} data={null} />,
        },
      ]}
    />
  )
}
