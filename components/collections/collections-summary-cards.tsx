import { formatCurrency, formatDate } from '@/lib/format'
import type { CollectionsOverview } from '@/lib/types/lending'
import styles from './collections.module.css'

function formatMinorCurrency(valueMinor: number, currency: string) {
  return formatCurrency(valueMinor / 100, currency)
}

function SummaryCard({ label, value, meta }: { label: string; value: string; meta: string }) {
  return (
    <article className={styles.summaryCard}>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{meta}</p>
    </article>
  )
}

export function CollectionsSummaryCards({ data }: { data: CollectionsOverview }) {
  return (
    <section className={styles.summaryGrid} aria-label="Collections summary">
      <SummaryCard label="Next cutoff receivable" value={formatMinorCurrency(data.summary.dueNowMinor, data.currency)} meta={data.currentCutoffDate ? formatDate(data.currentCutoffDate) : 'No current cutoff'} />
      <SummaryCard label="Upcoming" value={formatMinorCurrency(data.summary.upcomingMinor, data.currency)} meta="Later open cutoff schedules" />
      <SummaryCard label="Overdue" value={formatMinorCurrency(data.summary.overdueMinor, data.currency)} meta="Past-due outstanding schedules" />
      <SummaryCard label="Remaining to collect" value={formatMinorCurrency(data.summary.remainingToCollectMinor, data.currency)} meta="Across all actionable cutoffs" />
    </section>
  )
}
