import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import BorrowersPage from '@/app/(app)/borrowers/page'
import LoansPage from '@/app/(app)/loans/page'
import { LoadingAnnouncementProvider } from '@/components/shared/loading-announcement'
import { ToastProvider } from '@/components/shared/toast'

const router = { push: vi.fn(), replace: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const http = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', http.mockReset())
})

afterEach(() => vi.unstubAllGlobals())

function Providers({ children }: { children: ReactNode }) {
  return <ToastProvider><LoadingAnnouncementProvider>{children}</LoadingAnnouncementProvider></ToastProvider>
}

function borrower(page: number) {
  return { id: String(page), fullName: `Borrower ${page}`, borrowerNumber: `BR-${page}`, status: 'active' }
}

function loan(page: number) {
  return {
    id: String(page), loanNumber: `LN-${page}`, status: 'active',
    borrower: { ...borrower(page), displayName: `Borrower ${page}` },
    loanProduct: { currency: 'PHP' }, paymentDays: [15], paymentFrequency: 'monthly',
    principalAmountMinor: 10000, totalInterestAmountMinor: 500, installmentCount: 1,
    balances: { totalPaidAmountMinor: 0, totalOutstandingAmountMinor: 10500 },
  }
}

function results(page: number, row: unknown) {
  return Response.json({ items: [row], page, totalPages: 6, total: 101, limit: 20 })
}

function pendingPage() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => { resolve = done })
  http.mockReturnValueOnce(promise)
  return async (response: Response) => act(async () => resolve(response))
}

function pager() {
  return screen.getByRole('navigation', { name: 'Pagination' })
}

function nextPage() {
  return screen.getByLabelText('Go to next page')
}

it.each(['borrowers', 'loans'])('keeps the %s page number and controls aligned with the visible rows', async (list) => {
  const row = list === 'borrowers' ? borrower : loan
  const loansPage = (page: string) => LoansPage({ searchParams: Promise.resolve({ page, status: 'all', search: 'Borrower' }) })
  const first = pendingPage()
  const second = pendingPage()
  const view = render(list === 'borrowers' ? <BorrowersPage /> : await loansPage('1'), { wrapper: Providers })
  expect(screen.getByText(`Loading ${list}`)).toHaveClass('ui-sr-only')
  expect(view.container.querySelector('.ui-table-loading')).toHaveAttribute('aria-hidden', 'true')
  await first(results(1, row(1)))
  const currentRow = screen.getByText('Borrower 1')
  const table = screen.getByRole('table')
  const controls = pager().querySelectorAll('[aria-label^="Go to"]').length

  if (list === 'borrowers') {
    fireEvent.click(nextPage())
  } else {
    expect(nextPage()).toHaveAttribute('href', '/loans?page=2&status=all&search=Borrower')
    view.rerender(await loansPage('2'))
  }

  expect(screen.getByText('Loading page')).toHaveClass('ui-sr-only')
  expect(screen.getByText('Borrower 1')).toBe(currentRow)
  expect(table.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
  expect(nextPage()).toBeDisabled()
  expect(view.container.querySelector('.ui-table-loading')).toBeNull()
  const pendingSummary = pager().textContent
  const pendingPageLabel = pager().querySelector('[aria-current="page"]')?.getAttribute('aria-label')
  const pendingControls = pager().querySelectorAll('[aria-label^="Go to"]').length
  await second(results(2, row(2)))

  expect(pendingSummary).toContain('Page 1 of 6')
  expect(pendingPageLabel).toBe('Go to page 1')
  expect(pendingControls).toBe(controls)
  expect(screen.getByText('Borrower 2')).toBeInTheDocument()
  expect(screen.getByRole('table')).toBe(table)
  expect(pager()).toHaveTextContent('Page 2 of 6')
  expect(screen.getByLabelText('Go to page 2')).toHaveAttribute('aria-current', 'page')
  expect(screen.queryByText('Loading page')).toBeNull()
  expect(http).toHaveBeenCalledTimes(2)
})

it('retains the borrowers error, retry and filtered empty state', async () => {
  http.mockResolvedValueOnce(results(1, borrower(1)))
    .mockResolvedValueOnce(Response.json({ message: 'Temporary failure' }, { status: 503 }))
    .mockResolvedValueOnce(results(2, borrower(2)))
    .mockResolvedValueOnce(Response.json({ items: [], page: 1, totalPages: 0, total: 0, limit: 20 }))
  render(<BorrowersPage />, { wrapper: Providers })
  await screen.findByText('Borrower 1')
  fireEvent.click(nextPage())
  expect(await screen.findByRole('alert')).toHaveTextContent('Temporary failure')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText('Borrower 2')
  expect(pager()).toHaveTextContent('Page 2 of 6')
  expect(http.mock.calls[2][0]).toBe('/api/borrowers?page=2&itemsPerPage=20')
  fireEvent.click(screen.getByRole('button', { name: 'Defaulted' }))
  await screen.findByText('No defaulted borrowers')
  expect(http.mock.calls[3][0]).toBe('/api/borrowers?page=1&itemsPerPage=20&hasDefaultedLoan=true')
  expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull()
})
