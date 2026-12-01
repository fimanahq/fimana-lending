import { Suspense } from 'react'
import { CollectionsSummaryCards } from '@/components/collections/collections-summary-cards'
import { CollectionsOverviewCounts, CollectionsOverviewProvider } from '@/components/collections/collections-overview-context'
import { ErrorState, LoadingState, PageContainer } from '@/components/shared'
import styles from '@/components/collections/collections.module.css'
import { authorizedBackendRequestWithCurrentAccess } from '@/lib/server/backend'
import type { CollectionsOverview } from '@/lib/types/lending'

async function SummaryCards() {
  try {
    const data = await authorizedBackendRequestWithCurrentAccess<CollectionsOverview>(
      '/loans/collections-overview',
    )
    return <><CollectionsSummaryCards data={data} /><CollectionsOverviewCounts counts={data.sectionCounts} /></>
  } catch {
    return <ErrorState title="Unable to load collection totals" description="The borrower list is still available. Refresh to retry the totals." />
  }
}

export default function CollectionsListLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageContainer className={styles.page}>
      <CollectionsOverviewProvider>
        <Suspense fallback={<LoadingState title="Loading collection totals" description="Fetching the collection overview." />}>
          <SummaryCards />
        </Suspense>
        {children}
      </CollectionsOverviewProvider>
    </PageContainer>
  )
}
