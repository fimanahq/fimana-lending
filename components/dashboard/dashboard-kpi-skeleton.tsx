import { Skeleton } from '@/components/shared/display'
import dashboardStyles from './dashboard.module.css'
import { getDashboardClass } from './dashboard-styles'

const dashboardClass = (...values: Array<string | false | null | undefined>) => getDashboardClass(dashboardStyles, ...values)

const cards = [
  { tone: 'warm', rows: 4, wide: true },
  { tone: 'tinted', rows: 3 },
  { tone: 'sage', rows: 1 },
  { tone: 'ink', rows: 1 },
  { tone: 'tinted', rows: 1 },
  { tone: 'warningSoft', rows: 1 },
  { tone: 'tinted', rows: 1 },
]

export function DashboardKpiSkeleton() {
  return (
    <section className={dashboardClass('dashboard-overview__executive')} aria-busy="true" aria-label="Loading dashboard figures">
      <div className={dashboardClass('dashboard-overview__kpiGrid')} aria-hidden="true">
        {cards.map(({ tone, rows, wide }, index) => (
          <article
            key={index}
            className={dashboardClass(
              'dashboard-overview__statCard',
              'dashboard-overview__statCard--hasInfo',
              `dashboard-overview__statCard--${tone}`,
              wide && 'dashboard-overview__statCard--capitalBasis',
            )}
          >
            <Skeleton className={dashboardClass('dashboard-overview__statLabel')} />
            <Skeleton className={dashboardClass('dashboard-overview__statValue')} />
            <div className={dashboardClass('dashboard-overview__statBreakdown', wide && 'dashboard-overview__statBreakdown--wide')}>
              {Array.from({ length: rows }, (_, row) => (
                <div key={row} className={dashboardClass('dashboard-overview__statBreakdownRow')}>
                  <Skeleton />
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
