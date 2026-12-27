'use client'

import { useState } from 'react'
import { DashboardProfitByMonthChart } from '@/components/dashboard/dashboard-profit-by-month-chart'
import { StatInfoDisclosure } from '@/components/dashboard/dashboard-stat-info'
import {
  buildDashboardMonthlyReceivablesData,
  type DashboardMonthlyReceivablesData,
} from '@/components/dashboard/dashboard-overview-data'
import { Select } from '@/components/shared'
import {
  DASHBOARD_MONTHLY_RECEIVABLES_DESCRIPTION,
  DASHBOARD_MONTHLY_RECEIVABLES_TITLE,
} from './dashboard-copy'
import dashboardStyles from './dashboard.module.css'
import { DashboardLoadingPlaceholder } from './dashboard-loading-placeholder'
import { getDashboardClass } from './dashboard-styles'
import { useMonthlyReport } from './use-monthly-report'

const dashboardClass = (...values: Array<string | false | null | undefined>) => getDashboardClass(dashboardStyles, ...values)

export function DashboardMonthlyReceivables({
  currentYear,
  data,
  fallbackCurrency,
  yearOptions,
}: {
  currentYear: number
  data: DashboardMonthlyReceivablesData | null
  fallbackCurrency: string
  yearOptions: number[]
}) {
  const [selectedYear, setSelectedYear] = useState(data?.year ?? currentYear)
  const { activeData, error, isLoading } = useMonthlyReport(
    selectedYear, data, buildDashboardMonthlyReceivablesData,
  )
  const currency = activeData?.currency ?? fallbackCurrency

  return (
    <section className={dashboardClass('dashboard-overview__operator')}>
      <div className={dashboardClass('dashboard-overview__operatorHeader')}>
        <div className={dashboardClass('dashboard-overview__operatorInfoHeading')}>
          <div className={dashboardClass('dashboard-overview__operatorInfoTitleRow')}>
            <h2 className="section-title">{DASHBOARD_MONTHLY_RECEIVABLES_TITLE}</h2>
            <StatInfoDisclosure id="monthly-receivables-section-info" label="Show monthly receivables details">
              {DASHBOARD_MONTHLY_RECEIVABLES_DESCRIPTION}
            </StatInfoDisclosure>
          </div>
          <p className="muted">{DASHBOARD_MONTHLY_RECEIVABLES_DESCRIPTION}</p>
        </div>
        <Select
          id="dashboard-monthly-receivables-year"
          label="Year"
          value={String(selectedYear)}
          disabled={isLoading}
          onChange={(event) => setSelectedYear(Number(event.target.value))}
          className={dashboardClass('dashboard-overview__yearSelect')}
        >
          {yearOptions.map((year) => (
            <option key={year} value={year}>{year}</option>
          ))}
        </Select>
      </div>

      {activeData && error ? (
        <div className="notice" role="alert">Refresh failed. Showing previously loaded data. Reload to try again. {error}</div>
      ) : null}
      {isLoading ? (
        <section className={dashboardClass('dashboard-overview__interestCard')} aria-busy="true">
          <div className={dashboardClass('dashboard-overview__emptyState', 'dashboard-overview__emptyState--compact', 'dashboard-overview__loadingPlaceholder')}>
            <DashboardLoadingPlaceholder label={`Loading ${selectedYear} receivables`} />
          </div>
        </section>
      ) : error && !activeData ? (
        <section className={dashboardClass('dashboard-overview__interestCard')}>
          <div className="notice" role="alert">{error}</div>
        </section>
      ) : !activeData ? (
        <section className={dashboardClass('dashboard-overview__interestCard')}>
          <div className="notice" role="alert">
            Monthly receivables are unavailable. Reload the page to try again.
          </div>
        </section>
      ) : (
        <section className={dashboardClass('dashboard-overview__interestCard', 'dashboard-overview__infoCard')}>
          <div className={dashboardClass('dashboard-overview__tableCardHeader')}>
            <div className={dashboardClass('dashboard-overview__infoTitleGroup')}>
              <div className={dashboardClass('dashboard-overview__infoTitleRow')}>
                <h3>Monthly receivables</h3>
                <StatInfoDisclosure id="monthly-receivables-chart-info" label="Show monthly receivables chart details">
                  Actual collections are recorded by payment month. The current month&apos;s expected target is prorated through today.
                </StatInfoDisclosure>
              </div>
              <p>Actual collections are recorded by payment month. The current month&apos;s expected target is prorated through today.</p>
            </div>
          </div>

          {activeData.hasReceivables ? (
            <DashboardProfitByMonthChart
              currency={currency}
              rows={activeData.rows}
              variant="receivables"
            />
          ) : (
            <div className={dashboardClass('dashboard-overview__emptyState', 'dashboard-overview__emptyState--compact')}>
              <span className={dashboardClass('dashboard-overview__emptyIcon', 'dashboard-overview__emptyIcon--text')}>+</span>
              <div>
                <strong>No receivables for {activeData.year}</strong>
                <p>Scheduled installments and posted collections will appear here when data becomes available.</p>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  )
}
