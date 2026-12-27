import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LoanApplicationIntakeForm } from '@/components/loan-application-intake-form'
import { ToastProvider } from '@/components/shared'
import { LoanApplicationForm } from './loan-application-form'

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))

describe('Loan application first payment date', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['2024-02-21T15:59:59Z', '2024-02-29'],
    ['2024-02-21T16:00:00Z', '2024-03-15'],
  ])('uses eight Manila calendar days for a borrower request at %s', (instant, expected) => {
    vi.setSystemTime(new Date(instant))
    render(<LoanApplicationIntakeForm />)
    expect(screen.getByText(expected)).toBeInTheDocument()
  })

  it('computes a fresh default on each opening and keeps manual dates while editing', () => {
    const form = <ToastProvider><LoanApplicationForm borrowers={[]} /></ToastProvider>
    vi.setSystemTime(new Date('2024-02-21T15:59:59Z'))
    const first = render(form)
    const start = screen.getByLabelText('Start Date')
    expect(start).toHaveValue('2024-02-29')
    fireEvent.change(start, { target: { value: '2024-03-31' } })

    vi.setSystemTime(new Date('2024-02-21T16:00:00Z'))
    first.rerender(<ToastProvider><LoanApplicationForm borrowers={[]} /></ToastProvider>)
    expect(start).toHaveValue('2024-03-31')
    first.unmount()
    render(form)
    expect(screen.getByLabelText('Start Date')).toHaveValue('2024-03-15')
  })
})
