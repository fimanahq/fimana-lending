import { LoadingIndicator } from '@/components/shared'
import dashboardStyles from './dashboard.module.css'
import { getDashboardClass } from './dashboard-styles'

export function DashboardLoadingPlaceholder({ label }: { label: string }) {
  return (
    <LoadingIndicator className={getDashboardClass(dashboardStyles, 'dashboard-overview__loadingBar')} label={label} />
  )
}
