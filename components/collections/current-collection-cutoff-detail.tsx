'use client'

import { LoadingAnnouncement } from '@/components/shared/loading-announcement'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { LoanPaymentDialog } from '@/components/payments'
import { DataTable, EmptyState, Pagination, ProtectedLink as Link, TableShell } from '@/components/shared'
import { PaymentIcon } from '@/components/shared/table-icons'
import { formatCurrency, formatDate } from '@/lib/format'
import { buildLoanDetailPath } from '@/lib/loan-navigation'
import type { CurrentCollectionCutoffResponse } from '@/lib/types/lending'
import { getReceivableStatusLabel } from './collections-data'
import styles from './collections.module.css'

function formatMinorCurrency(valueMinor: number, currency: string) {
  return formatCurrency(valueMinor / 100, currency)
}

export function CurrentCollectionCutoffDetail({
  data,
  loading = false,
  onPageChange,
  returnPath,
}: {
  data: CurrentCollectionCutoffResponse
  loading?: boolean
  onPageChange: (page: number) => void
  returnPath: string
}) {
  const router = useRouter()
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [isRefreshing, startRefresh] = useTransition()
  const metrics = [
    { label: 'Current due', amount: data.currentDueMinor, meta: 'Unpaid on the current scheduled cutoff' },
    { label: 'Carried overdue', amount: data.carriedOverdueMinor, meta: 'Unpaid from earlier cutoff dates' },
    { label: 'Total to collect', amount: data.totalToCollectMinor, meta: 'Current due plus carried overdue' },
  ]

  return (
    <div className={styles.currentCutoffDetail}>
      <header className={styles.detailHeader}>
        <div className={styles.detailHeaderCopy}>
          <span className={styles.detailEyebrow}>Current collection cutoff</span>
          <h1>{data.currentCutoffDate ? formatDate(data.currentCutoffDate) : `As of ${formatDate(data.asOfDate)}`}</h1>
          <p>
            {data.loanCount.toLocaleString('en-PH')} loan{data.loanCount === 1 ? '' : 's'} across{' '}
            {data.borrowerCount.toLocaleString('en-PH')} borrower{data.borrowerCount === 1 ? '' : 's'}
          </p>
          {!data.currentCutoffDate ? <p>No upcoming scheduled cutoff; overdue balances remain collectible.</p> : null}
        </div>

        <div className={styles.detailBalance}>
          <span>
            Remaining to collect
            {isRefreshing ? <LoadingAnnouncement message="Refreshing cutoff data" /> : null}
          </span>
          <strong>{formatMinorCurrency(data.totalToCollectMinor, data.currency)}</strong>
          <p>Current due and carried overdue</p>
        </div>
      </header>

      <section className={`${styles.detailLedger} ${styles.currentLedger}`} aria-label="Current collection totals">
        {metrics.map((metric) => (
          <div key={metric.label} className={styles.detailLedgerItem}>
            <span>{metric.label}</span>
            <strong>{formatMinorCurrency(metric.amount, data.currency)}</strong>
            <p>{metric.meta}</p>
          </div>
        ))}
      </section>

      {data.loanCount === 0 ? (
        <EmptyState title="Nothing to collect in this cutoff" description="Current and overdue loan balances will appear here." />
      ) : (
        <div className={styles.paginatedTable}>
          <TableShell label="Borrowers and loans in the current collection cutoff" title="Borrowers & loans" aria-busy={loading || isRefreshing}>
            <DataTable>
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Loan</th>
                  <th className={styles.wrapHeader} title="Fully paid installments and partial installments paid over 50% count toward progress">Installment<br />progress</th>
                  <th>Current due</th>
                  <th className={styles.wrapHeader}>Carried<br />overdue</th>
                  <th className={styles.wrapHeader}>First unpaid<br />cutoff</th>
                  <th className={styles.wrapHeader}>Total to<br />collect</th>
                  <th className={styles.wrapHeader}>Collection<br />status</th>
                  <th>Loan status</th>
                  <th className={styles.detailActionColumn}><span className="ui-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.loans.map((loan) => {
                  const canPostPayment = loan.loanStatus === 'active' && loan.totalToCollectMinor > 0
                  const collectionStatus = loan.totalToCollectMinor <= 0
                    ? 'paid'
                    : loan.carriedOverdueMinor > 0
                      ? 'overdue'
                      : 'current'

                  return (
                    <tr key={loan.loanId}>
                      <td>
                        <Link href={buildLoanDetailPath(loan.loanId, returnPath)}>{loan.borrowerDisplayName}</Link>
                        <div className="muted micro-copy">{loan.borrowerNumber}</div>
                      </td>
                      <td><Link href={buildLoanDetailPath(loan.loanId, returnPath)}>{loan.loanNumber}</Link></td>
                      <td>{loan.installmentCount ? `${loan.creditedInstallmentCount}/${loan.installmentCount}` : '—'}</td>
                      <td>{formatMinorCurrency(loan.currentDueMinor, data.currency)}</td>
                      <td>{formatMinorCurrency(loan.carriedOverdueMinor, data.currency)}</td>
                      <td>{loan.firstUnpaidCutoffDate ? formatDate(loan.firstUnpaidCutoffDate) : '—'}</td>
                      <td>{formatMinorCurrency(loan.totalToCollectMinor, data.currency)}</td>
                      <td><span className={`status-pill ${collectionStatus}`}>{getReceivableStatusLabel(collectionStatus)}</span></td>
                      <td><span className={`status-pill ${loan.loanStatus}`}>{loan.loanStatus === 'completed' ? 'Completed' : 'Active'}</span></td>
                      <td className={`${styles.actions} ${styles.detailActionColumn}`}>
                        <button
                          type="button"
                          className="button-ghost table-action-icon"
                          aria-label={`Post payment for ${loan.borrowerDisplayName} ${loan.loanNumber}`}
                          title={canPostPayment ? 'Post payment' : 'Payment unavailable'}
                          disabled={loading || isRefreshing || !canPostPayment}
                          onClick={() => setSelectedLoanId(loan.loanId)}
                        >
                          <PaymentIcon />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </DataTable>
          </TableShell>
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            totalItems={data.pagination.total}
            itemLabel="loans"
            loading={loading}
            showLoadingIndicator={false}
            onPageChange={onPageChange}
          />
        </div>
      )}

      <LoanPaymentDialog
        open={Boolean(selectedLoanId)}
        loanId={selectedLoanId ?? ''}
        onClose={() => setSelectedLoanId(null)}
        onPaymentPosted={() => {
          setSelectedLoanId(null)
          startRefresh(() => router.refresh())
        }}
      />
    </div>
  )
}
