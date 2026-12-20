'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useTransition } from 'react'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  ProtectedLink as Link,
  TableShell,
  Tabs,
} from '@/components/shared'
import { formatCurrency, formatDate } from '@/lib/format'
import { buildLoanDetailPath } from '@/lib/loan-navigation'
import type {
  CollectionsDefaultedLoan,
  CollectionsPagination,
  CollectionsSummary,
  CollectionsSectionPage,
  CurrentCollectionCutoffResponse,
} from '@/lib/types/lending'
import { type CollectionSection } from './collections-data'
import { CurrentCollectionCutoffDetail } from './current-collection-cutoff-detail'
import { CollectionsSummaryCards } from './collections-summary-cards'
import { useCollectionsSectionCounts } from './collections-overview-context'
import { LoadingAnnouncement } from '@/components/shared/loading-announcement'
import { CutoffReceivablesTable } from './cutoff-receivables-table'
import styles from './collections.module.css'

function formatMinorCurrency(valueMinor: number, currency: string) {
  return formatCurrency(valueMinor / 100, currency)
}

function DefaultedLoansTable({
  currency,
  loading = false,
  loans,
  onPageChange,
  page,
  pagination,
  returnPath,
}: {
  currency: string
  loading?: boolean
  loans: CollectionsDefaultedLoan[]
  onPageChange: (page: number) => void
  page: number
  pagination: CollectionsPagination
  returnPath: string
}) {
  if (loans.length === 0) {
    return <EmptyState title="No collection exceptions" description="Defaulted loans will appear here as non-actionable exceptions." />
  }

  return (
    <div className={styles.paginatedTable}>
      <TableShell label="Defaulted loan exceptions" aria-busy={loading}>
        <DataTable>
          <thead>
            <tr>
              <th>Borrower</th>
              <th>Loan</th>
              <th>Defaulted</th>
              <th>Written-off principal</th>
              <th>Collected profit</th>
              <th>Net loss</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => (
              <tr key={loan.loanId}>
                <td>{loan.borrowerDisplayName}<div className="muted micro-copy">{loan.borrowerNumber}</div></td>
                <td><Link href={buildLoanDetailPath(loan.loanId, returnPath)}>{loan.loanNumber}</Link></td>
                <td>{loan.defaultedAt ? formatDate(loan.defaultedAt) : 'Not recorded'}</td>
                <td>{formatMinorCurrency(loan.writtenOffPrincipalMinor, currency)}</td>
                <td>{formatMinorCurrency(loan.collectedProfitMinor, currency)}</td>
                <td>{formatMinorCurrency(loan.netDefaultLossMinor, currency)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </TableShell>
      <Pagination
        page={page}
        totalPages={pagination.totalPages}
        totalItems={pagination.total}
        itemLabel="defaulted loans"
        loading={loading}
        showLoadingIndicator={false}
        onPageChange={onPageChange}
      />
    </div>
  )
}

export function CollectionsWorkspace({
  currentCollection,
  currentCollectionError,
  data,
  error,
  initialCursor,
  initialDirection,
  initialPage = 1,
  initialSection,
  showSummaryCards = true,
}: {
  currentCollection?: CurrentCollectionCutoffResponse | null
  currentCollectionError?: string
  data: CollectionsSectionPage | CollectionsSummary | null
  error?: string
  initialCursor?: string
  initialDirection?: 'older' | 'newer'
  initialPage?: number
  initialSection: CollectionSection
  showSummaryCards?: boolean
}) {
  const pathname = usePathname()
  const overviewSectionCounts = useCollectionsSectionCounts()
  const sectionCounts = overviewSectionCounts ?? (data && 'sectionCounts' in data ? data.sectionCounts : null)
  const router = useRouter()
  const [isPagePending, startPageTransition] = useTransition()
  const [isSectionPending, startSectionTransition] = useTransition()
  const activeSection = initialSection === 'current-cutoff' ? initialSection : data?.section ?? initialSection
  const page = activeSection === 'current-cutoff'
    ? currentCollection?.pagination.page ?? initialPage
    : data?.pagination.page ?? initialPage
  const numberedPagination = data && 'totalPages' in data.pagination
    ? data.pagination
    : { page: 1, limit: 20, total: 0, totalPages: 1 }

  const buildCollectionsPath = useCallback((section: CollectionSection, nextPage: number) => {
    const searchParams = new URLSearchParams({ section })
    if (nextPage > 1) searchParams.set('page', String(nextPage))
    return `${pathname}?${searchParams.toString()}`
  }, [pathname])

  const buildClosedPath = (direction: 'older' | 'newer', cursor: string, nextPage: number) => {
    const searchParams = new URLSearchParams({ section: 'closed', cursor, direction, page: String(nextPage) })
    return `${pathname}?${searchParams.toString()}`
  }

  useEffect(() => {
    if ((activeSection !== 'current-cutoff' && !data) || page === initialPage) return

    router.replace(buildCollectionsPath(activeSection, page), { scroll: false })
  }, [activeSection, buildCollectionsPath, data, initialPage, page, router])

  const sectionError = (
    <ErrorState
      title="Unable to load collections"
      description={error || 'Collections data is unavailable.'}
      action={<Button variant="secondary" onClick={() => router.refresh()}>Retry</Button>}
    />
  )

  const handleSectionChange = (value: string) => {
    const nextSection = value as CollectionSection
    startSectionTransition(() => {
      router.replace(buildCollectionsPath(nextSection, 1), { scroll: false })
    })
  }

  const handlePageChange = (nextPage: number) => {
    startPageTransition(() => {
      router.replace(buildCollectionsPath(activeSection, nextPage), { scroll: false })
    })
  }

  const handleCursorPageChange = (direction: 'older' | 'newer', cursor: string) => {
    startPageTransition(() => {
      router.replace(buildClosedPath(direction, cursor, direction === 'older' ? page + 1 : Math.max(1, page - 1)), { scroll: false })
    })
  }

  const openCutoff = (cutoffDate: string) => {
    const searchParams = new URLSearchParams({ section: activeSection })
    if (page > 1) searchParams.set('page', String(page))
    if (activeSection === 'closed' && initialCursor) {
      searchParams.set('cursor', initialCursor)
      if (initialDirection === 'newer') searchParams.set('direction', 'newer')
    }
    router.push(`/collections/${encodeURIComponent(cutoffDate)}?${searchParams.toString()}`)
  }

  const tabs = [
    {
      value: 'current-cutoff',
      label: 'Current Cutoff',
      content: currentCollection ? (
        <CurrentCollectionCutoffDetail
          data={currentCollection}
          loading={isPagePending}
          onPageChange={handlePageChange}
          returnPath={buildCollectionsPath('current-cutoff', page)}
        />
      ) : (
        <ErrorState
          title="Unable to load current cutoff"
          description={currentCollectionError || 'Current cutoff data is unavailable.'}
          action={<Button variant="secondary" onClick={() => router.refresh()}>Retry</Button>}
        />
      ),
    },
    {
      value: 'current-upcoming',
      label: sectionCounts ? `Current & Upcoming (${sectionCounts['current-upcoming']})` : 'Current & Upcoming',
      content: data ? (
        <CutoffReceivablesTable
          currency={data.currency}
          emptyTitle="No current or upcoming cutoffs"
          emptyDescription="There are no open non-overdue cutoff balances."
          page={page}
          pagination={numberedPagination}
          loading={isPagePending}
          onPageChange={handlePageChange}
          receivables={data.receivableByCutoff}
          title="Current & Upcoming"
          onSelectCutoff={openCutoff}
        />
      ) : sectionError,
    },
    {
      value: 'overdue',
      label: sectionCounts ? `Overdue (${sectionCounts.overdue})` : 'Overdue',
      content: data ? (
        <CutoffReceivablesTable
          currency={data.currency}
          emptyTitle="No overdue cutoffs"
          emptyDescription="There are no past-due cutoff balances to collect."
          page={page}
          pagination={numberedPagination}
          loading={isPagePending}
          onPageChange={handlePageChange}
          receivables={data.receivableByCutoff}
          title="Overdue"
          onSelectCutoff={openCutoff}
        />
      ) : sectionError,
    },
    {
      value: 'closed',
      label: sectionCounts ? `Closed (${sectionCounts.closed})` : 'Closed',
      content: data ? (
        <CutoffReceivablesTable
          currency={data.currency}
          cursorPagination={'cursorPagination' in data ? data.cursorPagination : undefined}
          emptyTitle="No closed cutoffs"
          emptyDescription="Fully collected cutoff groups will appear here."
          page={page}
          pagination={data.pagination}
          loading={isPagePending}
          onCursorPageChange={handleCursorPageChange}
          onPageChange={handlePageChange}
          receivables={data.receivableByCutoff}
          title="Closed cutoffs"
          onSelectCutoff={openCutoff}
        />
      ) : sectionError,
    },
    {
      value: 'defaulted',
      label: sectionCounts ? `Defaulted (${sectionCounts.defaulted})` : 'Defaulted',
      content: data ? (
        <DefaultedLoansTable
          currency={data.currency}
          loans={data.exceptions}
          page={page}
          pagination={numberedPagination}
          loading={isPagePending}
          onPageChange={handlePageChange}
          returnPath={buildCollectionsPath('defaulted', page)}
        />
      ) : sectionError,
    },
  ]

  return (
    <>
      {isPagePending ? <LoadingAnnouncement message="Loading collections page" /> : null}
      {showSummaryCards && data && 'summary' in data ? <CollectionsSummaryCards data={data} /> : null}
      <Tabs label="Collection sections" items={tabs} loading={isSectionPending} value={activeSection} onValueChange={handleSectionChange} />
    </>
  )
}
