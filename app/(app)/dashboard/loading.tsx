import { DashboardKpiFallback } from '@/components/dashboard/dashboard-kpi-panel'
import { DashboardDetailsFallback } from '@/components/dashboard/dashboard-loading-placeholder'
import dashboardStyles from '@/components/dashboard/dashboard.module.css'
import { classNames } from '@/utils/class-names'

export default function DashboardLoading() {
  return (
    <div className={classNames('stack', dashboardStyles['dashboard-overview'])}>
      <DashboardKpiFallback />
      <DashboardDetailsFallback />
    </div>
  )
}
