import { Skeleton } from '@/components/shared/display'
import { LoadingAnnouncement } from '@/components/shared/loading-announcement'
import dashboardStyles from './dashboard.module.css'
import { getDashboardClass } from './dashboard-styles'

export function DashboardLoadingPlaceholder({ label, inline = false }: { label: string; inline?: boolean }) {
  return (
    <>
      <LoadingAnnouncement message={label} />
      {inline ? null : <Skeleton lines={3} />}
    </>
  )
}

export function DashboardDetailsFallback() {
  return (
    <section className={dashboardStyles['dashboard-overview__activeLoansPanel']}>
      <LoadingAnnouncement message="Loading lending details" />
      <div className={dashboardStyles['dashboard-overview__activeLoansBody']} aria-hidden="true">
        <div className={getDashboardClass(dashboardStyles, 'dashboard-overview__activeLoansMain', 'dashboard-overview__deferredBlock')}>
          <Skeleton lines={4} />
        </div>
        <div className={dashboardStyles['dashboard-overview__activeLoansAttention']}>
          <Skeleton lines={3} />
        </div>
      </div>
    </section>
  )
}
