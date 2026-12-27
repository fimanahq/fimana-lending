import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ReportsPage from '@/app/(app)/reports/page'
import { apiRequest } from '@/lib/client-api'
import { postLoanPayment } from '@/services/payments'

vi.mock('@/lib/server/backend', () => ({
  authorizedBackendRequestWithCurrentAccess: async () => ({
    currency: 'PHP',
    interestByCutoff: [{ cutoffDate: '2025-12-31' }],
  }),
}))

vi.mock('@/components/dashboard/dashboard-profit-by-month-chart', () => ({
  DashboardProfitByMonthChart: ({ rows, variant }: {
    rows: { netProfitMinor: number; actualReceivableMinor: number }[]
    variant?: string
  }) => <div>{variant === 'receivables' ? rows[0].actualReceivableMinor : rows[0].netProfitMinor}</div>,
}))

const http = vi.fn<typeof fetch>()
const report = (amount: number, year = 2026) => Response.json({
  year, timezone: 'Asia/Manila', currency: 'PHP',
  rows: [{
    monthKey: `${year}-01`, interestDueMinor: 0, interestCollectedMinor: amount,
    penaltyCollectedMinor: 0, totalProfitMinor: amount, actualReceivableMinor: amount * 2, paymentCount: 1,
  }],
})

function pending() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => { resolve = done })
  return { promise, resolve }
}

function payment() {
  return postLoanPayment('synthetic', { amountMinor: 500, method: 'cash', paymentDate: '2026-01-15' })
}

beforeEach(() => {
  vi.setSystemTime(new Date('2026-06-10T00:00:00Z'))
  vi.stubGlobal('fetch', http.mockReset())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('fetches again on ordinary navigation back after a settled report', async () => {
  http.mockResolvedValueOnce(report(1000)).mockResolvedValueOnce(report(2500))
  const first = render(await ReportsPage())
  await screen.findByText('1000')
  first.unmount()
  render(await ReportsPage())
  expect(await screen.findByText('2500')).toBeInTheDocument()
  expect(http).toHaveBeenCalledTimes(2)
})

it('does not reuse a pre-payment request when navigating away and back', async () => {
  const old = pending()
  http.mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(report(2500))
  const first = render(await ReportsPage())
  first.unmount()
  await payment()
  render(await ReportsPage())
  await act(async () => old.resolve(report(1000)))
  expect(screen.queryByText('1000')).toBeNull()
  expect(http.mock.calls.map(([path]) => path)).toEqual([
    '/api/dashboard/profit-by-month?year=2026',
    '/api/loans/synthetic/payments',
    '/api/dashboard/profit-by-month?year=2026',
  ])
  expect(await screen.findByText('2500')).toBeInTheDocument()
})

it('refreshes a restored report in place and ignores ordinary page shows and rerenders', async () => {
  const fresh = pending()
  http.mockResolvedValueOnce(report(1000)).mockReturnValueOnce(fresh.promise)
  const page = render(<StrictMode>{await ReportsPage()}</StrictMode>)
  const chart = await screen.findByText('1000')
  page.rerender(<StrictMode>{await ReportsPage()}</StrictMode>)
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: false }))
  expect(http).toHaveBeenCalledTimes(1)
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
  expect(http).toHaveBeenCalledTimes(2)
  expect(chart).toBeInTheDocument()
  expect(screen.queryByText('Loading 2026 profit')).toBeNull()
  await act(async () => fresh.resolve(report(2500)))
  expect(screen.getByText('2500')).toBe(chart)
})

it('updates receivables after a successful change, ignoring read-only requests and failed saves', async () => {
  http.mockResolvedValueOnce(report(1000)).mockResolvedValueOnce(report(1000))
    .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({}, { status: 400 }))
    .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(report(2300))
  render(await ReportsPage())
  await screen.findByText('1000')
  fireEvent.click(screen.getByRole('tab', { name: 'Receivables' }))
  await screen.findByText('2000')
  await act(async () => {
    await apiRequest('/api/preview', { method: 'POST', readOnly: true })
    await expect(payment()).rejects.toThrow()
  })
  expect(http).toHaveBeenCalledTimes(4)
  await act(async () => { await payment() })
  expect(http).toHaveBeenCalledTimes(6)
  expect(await screen.findByText('4600')).toBeInTheDocument()
})

it('reuses unchanged years and refreshes invalidated years only when selected', async () => {
  const prior = pending()
  http.mockResolvedValueOnce(report(1000)).mockResolvedValueOnce(report(800, 2025))
    .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(report(2500))
    .mockReturnValueOnce(prior.promise)
  render(await ReportsPage())
  await screen.findByText('1000')
  const year = screen.getByRole('combobox', { name: 'Year' })
  fireEvent.change(year, { target: { value: '2025' } })
  await screen.findByText('800')
  fireEvent.change(year, { target: { value: '2026' } })
  expect(screen.getByText('1000')).toBeInTheDocument()
  expect(http).toHaveBeenCalledTimes(2)

  await act(async () => { await payment() })
  expect(http).toHaveBeenCalledTimes(4)
  await screen.findByText('2500')
  fireEvent.change(year, { target: { value: '2025' } })
  expect(screen.getByText('800')).toBeInTheDocument()
  expect(year).toBeEnabled()
  expect(http.mock.calls[4][0]).toBe('/api/dashboard/profit-by-month?year=2025')
  await act(async () => prior.resolve(report(1200, 2025)))
  expect(screen.getByText('1200')).toBeInTheDocument()
  fireEvent.change(year, { target: { value: '2026' } })
  expect(screen.getByText('2500')).toBeInTheDocument()
  expect(http).toHaveBeenCalledTimes(5)
})

it('keeps the chart with a warning on refresh failure and recovers on the next restore', async () => {
  http.mockResolvedValueOnce(report(1000))
    .mockResolvedValueOnce(Response.json({ message: 'Offline' }, { status: 503 }))
    .mockResolvedValueOnce(report(2500))
  render(await ReportsPage())
  const chart = await screen.findByText('1000')
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
  expect(http).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('alert')).toHaveTextContent('Showing previously loaded data')
  expect(chart).toBeInTheDocument()
  expect(http).toHaveBeenCalledTimes(2)
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
  expect(await screen.findByText('2500')).toBe(chart)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(http).toHaveBeenCalledTimes(3)
})
